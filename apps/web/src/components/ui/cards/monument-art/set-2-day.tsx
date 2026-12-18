import { useId } from 'react';

/**
 * Planches diurnes 7 à 12 du Patrimoine — les mêmes monuments que
 * `set-2.tsx`, en pleine lumière du jour : ciels clairs, soleil chaleureux,
 * pierres et feuillages éclaircis, bas de scène calme et lumineux pour le
 * texte à l'encre foncée. Voir `types.ts` pour le contrat d'art (repère
 * 200×280, aucun texte, jetons uniquement).
 */

/* ── 1. Cathédrale de Chartres — façade frontale, tours asymétriques ─────── */

export function CathedraleChartresDayArt() {
  const uid = useId().replace(/:/g, '');
  return (
    <>
      <defs>
        <linearGradient id={`${uid}-chartres-ciel`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.3" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.55" stopColor="var(--color-jour-horizon)" />
          <stop offset="0.7" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <linearGradient id={`${uid}-chartres-pierre`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-vellum)" />
          <stop offset="0.45" stopColor="var(--color-jour-pierre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
        </linearGradient>
        <linearGradient id={`${uid}-chartres-verre`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-verdigris)" />
          <stop offset="0.5" stopColor="var(--color-indigo)" />
          <stop offset="1" stopColor="var(--color-oxide)" />
        </linearGradient>
        <linearGradient id={`${uid}-chartres-sol`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-pierre)" />
          <stop offset="0.35" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <radialGradient id={`${uid}-chartres-lueur`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="var(--color-jour-soleil)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ciel clair, soleil chaleureux et nuages légers */}
      <rect width="200" height="280" fill={`url(#${uid}-chartres-ciel)`} />
      <circle cx="166" cy="44" r="20" fill={`url(#${uid}-chartres-lueur)`} opacity="0.85" />
      <circle cx="166" cy="44" r="8" fill="var(--color-jour-soleil)" />
      <circle cx="166" cy="44" r="4.5" fill="var(--color-jour-soleil-pale)" opacity="0.9" />
      <g fill="var(--color-vellum)" opacity="0.8">
        <ellipse cx="38" cy="36" rx="16" ry="4" />
        <ellipse cx="48" cy="31" rx="10" ry="4" />
        <ellipse cx="28" cy="32" rx="8" ry="3" />
        <ellipse cx="132" cy="26" rx="13" ry="3.2" />
        <ellipse cx="140" cy="22" rx="8" ry="3" />
        <ellipse cx="104" cy="52" rx="12" ry="3" />
        <ellipse cx="112" cy="48" rx="7" ry="2.6" />
        <ellipse cx="184" cy="78" rx="10" ry="2.6" />
        <ellipse cx="24" cy="72" rx="11" ry="2.8" />
      </g>
      <g fill="var(--color-jour-brume)" opacity="0.5">
        <ellipse cx="42" cy="39" rx="14" ry="2.4" />
        <ellipse cx="136" cy="29" rx="11" ry="2" />
        <ellipse cx="108" cy="55" rx="9" ry="2" />
      </g>

      {/* Ornement : double filet et frise d'arcs gothiques */}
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
        x="8"
        y="8"
        width="184"
        height="264"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.6"
      />
      <path
        d="M14 16 Q18 9.5 22 16 Q26 9.5 30 16 Q34 9.5 38 16 Q42 9.5 46 16 Q50 9.5 54 16 Q58 9.5 62 16 Q66 9.5 70 16 Q74 9.5 78 16 Q82 9.5 86 16 Q90 9.5 94 16 Q98 9.5 102 16 Q106 9.5 110 16 Q114 9.5 118 16 Q122 9.5 126 16 Q130 9.5 134 16 Q138 9.5 142 16 Q146 9.5 150 16 Q154 9.5 158 16 Q162 9.5 166 16 Q170 9.5 174 16 Q178 9.5 182 16"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.7"
        opacity="0.6"
      />

      {/* Lumière de la rosace */}
      <circle cx="100" cy="134" r="34" fill={`url(#${uid}-chartres-lueur)`} opacity="0.6" />

      {/* Arcs-boutants et culées */}
      <rect
        x="28"
        y="150"
        width="6"
        height="38"
        fill={`url(#${uid}-chartres-pierre)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <polygon
        points="27,150 31,136 35,150"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass)"
        strokeWidth="0.4"
      />
      <path
        d="M48 126 Q36 134 32 152 L27 150 Q31 130 48 120 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.9"
      />
      <path
        d="M46 134 Q39 140 35 154"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.5"
        opacity="0.7"
      />
      <rect
        x="166"
        y="150"
        width="6"
        height="38"
        fill={`url(#${uid}-chartres-pierre)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <polygon
        points="165,150 169,136 173,150"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass)"
        strokeWidth="0.4"
      />
      <path
        d="M152 126 Q164 134 168 152 L173 150 Q169 130 152 120 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.9"
      />
      <path
        d="M154 134 Q161 140 165 154"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.5"
        opacity="0.7"
      />

      {/* Tour gauche, plus basse, coiffée d'un toit pyramidal */}
      <rect x="48" y="66" width="30" height="122" fill={`url(#${uid}-chartres-pierre)`} />
      <polygon
        points="48,66 63,48 78,66"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.7"
      />
      <path
        d="M63 54 L56 66 M63 54 L70 66"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
        opacity="0.7"
      />
      <line x1="63" y1="48" x2="63" y2="40" stroke="var(--color-brass-deep)" strokeWidth="0.7" />
      <line
        x1="59.5"
        y1="43"
        x2="66.5"
        y2="43"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <circle cx="63" cy="39.5" r="1.1" fill="var(--color-brass-deep)" />
      <path
        d="M48 82 H78 M48 112 H78 M48 124 H78 M48 156 H78 M48 174 H78"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.55"
      />
      <path
        d="M53 108 V94 Q56 86 59 94 V108 Z M67 108 V94 Q70 86 73 94 V108 Z M53 148 V136 Q56 128 59 136 V148 Z M67 148 V136 Q70 128 73 136 V148 Z"
        fill={`url(#${uid}-chartres-verre)`}
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.6"
        opacity="0.9"
      />
      <path
        d="M56 92 V106 M70 92 V106 M56 134 V146 M70 134 V146"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.4"
        opacity="0.6"
      />

      {/* Tour droite et sa flèche élancée */}
      <rect x="122" y="58" width="30" height="130" fill={`url(#${uid}-chartres-pierre)`} />
      <polygon
        points="122,58 137,26 152,58"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M137 32 L131 58 M137 32 L143 58"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
        opacity="0.65"
      />
      <g fill="var(--color-jour-soleil-pale)" opacity="0.85">
        <circle cx="133.25" cy="34" r="1" />
        <circle cx="129.5" cy="42" r="1" />
        <circle cx="125.75" cy="50" r="1" />
        <circle cx="140.75" cy="34" r="1" />
        <circle cx="144.5" cy="42" r="1" />
        <circle cx="148.25" cy="50" r="1" />
      </g>
      <line x1="137" y1="26" x2="137" y2="19" stroke="var(--color-brass-deep)" strokeWidth="0.7" />
      <line x1="133" y1="21" x2="141" y2="21" stroke="var(--color-brass-deep)" strokeWidth="0.6" />
      <circle cx="137" cy="18.5" r="1.1" fill="var(--color-brass-deep)" />
      <polygon
        points="120,58 122,44 124,58"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <polygon
        points="150,58 152,44 154,58"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <path
        d="M122 76 H152 M122 116 H152 M122 130 H152 M122 158 H152 M122 174 H152"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.55"
      />
      <path
        d="M128 112 V96 Q130.5 88 133 96 V112 Z M141 112 V96 Q143.5 88 146 96 V112 Z M128 152 V136 Q130.5 128 133 136 V152 Z M141 152 V136 Q143.5 128 146 136 V152 Z"
        fill={`url(#${uid}-chartres-verre)`}
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.6"
        opacity="0.9"
      />
      <circle
        cx="137"
        cy="124"
        r="4"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
      />
      <path
        d="M137 121 V127 M134 124 H140"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.4"
        opacity="0.8"
      />

      {/* Nef centrale, gable et rosace rayonnante */}
      <rect x="78" y="102" width="44" height="86" fill={`url(#${uid}-chartres-pierre)`} />
      <polygon
        points="78,102 100,78 122,102"
        fill={`url(#${uid}-chartres-pierre)`}
        stroke="var(--color-brass)"
        strokeWidth="0.7"
      />
      <g fill="var(--color-jour-terre)">
        <circle cx="85" cy="96" r="1" />
        <circle cx="91" cy="90" r="1" />
        <circle cx="115" cy="96" r="1" />
        <circle cx="109" cy="90" r="1" />
      </g>
      <circle
        cx="100"
        cy="92"
        r="3.5"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
      />
      <circle
        cx="100"
        cy="134"
        r="12.5"
        fill={`url(#${uid}-chartres-verre)`}
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.8"
      />
      <circle cx="100" cy="134" r="15" fill="none" stroke="var(--color-brass)" strokeWidth="1.1" />
      <path
        d="M100 134 L112.5 134 M100 134 L108.8 142.8 M100 134 L100 146.5 M100 134 L91.2 142.8 M100 134 L87.5 134 M100 134 L91.2 125.2 M100 134 L100 121.5 M100 134 L108.8 125.2"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
        opacity="0.85"
      />
      <circle cx="100" cy="134" r="3" fill="var(--color-medal-or)" />
      <g stroke="var(--color-jour-soleil-pale)" strokeWidth="0.4">
        <circle cx="107.5" cy="134" r="1.9" fill="var(--color-oxide)" />
        <circle cx="105.3" cy="139.3" r="1.9" fill="var(--color-verdigris)" />
        <circle cx="100" cy="141.5" r="1.9" fill="var(--color-medal-or)" />
        <circle cx="94.7" cy="139.3" r="1.9" fill="var(--color-oxide)" />
        <circle cx="92.5" cy="134" r="1.9" fill="var(--color-verdigris)" />
        <circle cx="94.7" cy="128.7" r="1.9" fill="var(--color-medal-or)" />
        <circle cx="100" cy="126.5" r="1.9" fill="var(--color-oxide)" />
        <circle cx="105.3" cy="128.7" r="1.9" fill="var(--color-verdigris)" />
      </g>

      {/* Galerie des rois et portails à voussures */}
      <rect
        x="82"
        y="153"
        width="36"
        height="7"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M89 153 V160 M96 153 V160 M103 153 V160 M110 153 V160 M82 157 Q85.5 152 89 157 Q92.5 152 96 157 Q99.5 152 103 157 Q106.5 152 110 157 Q113.5 152 117 157"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.5"
        opacity="0.75"
      />
      <path
        d="M89 188 V176 Q89 166 100 161 Q111 166 111 176 V188"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="1"
      />
      <path
        d="M91 188 V175 Q91 168 100 164 Q109 168 109 175 V188 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M94 188 V176 Q94 171 100 168 Q106 171 106 176 V188 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.4"
      />
      <path
        d="M100 168 V188"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
        opacity="0.85"
      />
      <path
        d="M80 188 V179 Q80 173 85 170 Q90 173 90 179 V188"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M82 188 V180 Q82 175.5 85 174 Q88 175.5 88 180 V188 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <path
        d="M83.5 188 V181 Q83.5 177.5 85 176.5 Q86.5 177.5 86.5 181 V188 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.35"
      />
      <path
        d="M110 188 V179 Q110 173 115 170 Q120 173 120 179 V188"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M112 188 V180 Q112 175.5 115 174 Q118 175.5 118 180 V188 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <path
        d="M113.5 188 V181 Q113.5 177.5 115 176.5 Q116.5 177.5 116.5 181 V188 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.35"
      />

      {/* Parvis clair et labyrinthe discret */}
      <rect x="0" y="188" width="200" height="92" fill={`url(#${uid}-chartres-sol)`} />
      <ellipse cx="100" cy="190" rx="74" ry="4" fill="var(--color-jour-ombre)" opacity="0.1" />
      <path
        d="M0 188 H200 M38 191 H162 M44 194 H156"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
        opacity="0.45"
      />
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.7" opacity="0.45">
        <circle cx="100" cy="208" r="14" strokeDasharray="18 5" />
        <circle cx="100" cy="208" r="11" strokeDasharray="12 4" strokeDashoffset="4" />
        <circle cx="100" cy="208" r="8" strokeDasharray="9 3" strokeDashoffset="2" />
        <circle cx="100" cy="208" r="5" strokeDasharray="6 2" />
        <circle cx="100" cy="208" r="2.4" />
        <path d="M100 194 V197 M113 203 L117 201 M109 219 L111 223 M91 219 L89 223 M87 203 L83 201" />
      </g>
    </>
  );
}

/* ── 2. Citadelle de Calvi — promontoire génois sur la baie en plein jour ── */

export function CitadelleCalviDayArt() {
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
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.45" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.82" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-calvi-mer`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="128"
          x2="0"
          y2="280"
        >
          <stop offset="0" stopColor="var(--color-jour-eau)" />
          <stop offset="0.28" stopColor="var(--color-jour-eau)" />
          <stop offset="0.55" stopColor="var(--color-jour-eau-profonde)" />
          <stop offset="0.76" stopColor="var(--color-jour-eau)" />
          <stop offset="0.9" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-calvi-rocher`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="96"
          x2="0"
          y2="196"
        >
          <stop offset="0" stopColor="var(--color-jour-pierre)" />
          <stop offset="0.3" stopColor="var(--color-jour-horizon)" />
          <stop offset="0.58" stopColor="var(--color-jour-terre)" />
          <stop offset="0.82" stopColor="var(--color-jour-pierre-ombre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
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
          <stop offset="0.55" stopColor="var(--color-jour-pierre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
        </linearGradient>
        <radialGradient id={`${uid}-calvi-soleil`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.95" />
          <stop offset="0.45" stopColor="var(--color-jour-soleil)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ciel azur pâle, soleil, nuages et mer */}
      <rect x="0" y="0" width="200" height="132" fill={`url(#${uid}-calvi-ciel)`} />
      <circle cx="158" cy="42" r="26" fill={`url(#${uid}-calvi-soleil)`} opacity="0.85" />
      <circle cx="158" cy="42" r="8" fill="var(--color-jour-soleil)" />
      <circle cx="158" cy="42" r="4.5" fill="var(--color-jour-soleil-pale)" opacity="0.9" />
      <g fill="var(--color-vellum)" opacity="0.8">
        <ellipse cx="38" cy="26" rx="16" ry="3.8" />
        <ellipse cx="48" cy="22" rx="10" ry="3.4" />
        <ellipse cx="28" cy="23" rx="8" ry="2.8" />
        <ellipse cx="104" cy="44" rx="14" ry="3.2" />
        <ellipse cx="112" cy="40" rx="8" ry="2.8" />
        <ellipse cx="184" cy="66" rx="11" ry="2.8" />
        <ellipse cx="18" cy="74" rx="10" ry="2.6" />
        <ellipse cx="74" cy="72" rx="12" ry="2.8" />
      </g>
      <g fill="var(--color-jour-brume)" opacity="0.5">
        <ellipse cx="42" cy="29" rx="13" ry="2.2" />
        <ellipse cx="108" cy="47" rx="10" ry="2" />
      </g>
      <rect x="0" y="130" width="200" height="150" fill={`url(#${uid}-calvi-mer)`} />

      {/* Montagnes corses à l'horizon */}
      <path
        d="M0 131 L22 113 L46 121 L74 104 L102 118 L128 109 L160 121 L184 112 L200 120 V133 H0 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.45"
      />
      <path
        d="M0 132 L28 120 L54 126 L86 115 L114 125 L144 117 L172 126 L200 119 V134 H0 Z"
        fill="var(--color-jour-eau-profonde)"
        opacity="0.55"
      />
      <path
        d="M0 132 L28 120 L54 126 L86 115 M114 125 L144 117 L172 126"
        fill="none"
        stroke="var(--color-jour-feuille-profonde)"
        strokeWidth="0.6"
        opacity="0.45"
      />

      {/* Vagues et reflet du soleil */}
      <g fill="none" stroke="var(--color-vellum)" strokeWidth="0.6" opacity="0.4">
        <path d="M0 142 Q10 137 20 142 T40 142 T60 142 T80 142 T100 142 T120 142 T140 142 T160 142 T180 142 T200 142" />
        <path d="M0 154 Q10 149 20 154 T40 154 T60 154 T80 154 T100 154 T120 154 T140 154 T160 154 T180 154 T200 154" />
        <path d="M0 168 Q10 163 20 168 T40 168 T60 168 T80 168 T100 168 T120 168 T140 168 T160 168 T180 168 T200 168" />
      </g>
      <g fill="var(--color-jour-soleil-pale)">
        <rect x="153" y="134" width="10" height="1.2" rx="0.6" opacity="0.65" />
        <rect x="148" y="139" width="20" height="1.4" rx="0.7" opacity="0.55" />
        <rect x="154" y="145" width="10" height="1.4" rx="0.7" opacity="0.45" />
        <rect x="146" y="151" width="24" height="1.6" rx="0.8" opacity="0.35" />
        <rect x="152" y="159" width="12" height="1.5" rx="0.7" opacity="0.28" />
        <rect x="144" y="168" width="28" height="1.6" rx="0.8" opacity="0.2" />
      </g>

      {/* Promontoire rocheux */}
      <path
        d="M0 190 L0 166 L10 150 L18 134 L26 118 L36 106 L48 98 L120 98 L132 110 L140 126 L148 146 L154 164 L162 180 L170 192 Q150 196 130 194 Q110 198 90 194 Q68 198 46 195 Q22 198 0 190 Z"
        fill={`url(#${uid}-calvi-rocher)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <path
        d="M120 98 L132 110 L140 126 L148 146 L154 164 L162 180 L170 192 L148 194 L134 168 L124 142 L114 120 Z"
        fill="var(--color-jour-ombre)"
        opacity="0.16"
      />
      <path
        d="M48 98 L36 106 L26 118 L18 134 L10 150 L0 166 L0 190 L8 176 L18 154 L26 136 L36 118 L50 104 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.4"
      />
      <g fill="none" stroke="var(--color-jour-ombre)" strokeWidth="0.6" opacity="0.35">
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
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="74,70 82,62 90,70"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <circle cx="82" cy="76" r="1.3" fill="var(--color-jour-eau-profonde)" opacity="0.8" />
      <rect
        x="88"
        y="66"
        width="14"
        height="20"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="86,66 95,58 104,66"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <g fill="var(--color-jour-eau-profonde)" opacity="0.8">
        <circle cx="94" cy="73" r="1.2" />
        <circle cx="94" cy="79" r="1.2" />
      </g>
      <rect
        x="103"
        y="60"
        width="7"
        height="26"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="102,60 106.5,50 111,60"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <path
        d="M106.5 50 V46 M104.5 47.5 H108.5"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <circle cx="106.5" cy="67" r="1" fill="var(--color-jour-eau-profonde)" opacity="0.8" />

      {/* Remparts crénelés */}
      <path
        d="M44 100 V84 H49 V80 H54 V84 H59 V80 H64 V84 H69 V80 H74 V84 H79 V80 H84 V84 H89 V80 H94 V84 H99 V80 H104 V84 H109 V80 H114 V84 H119 V80 H124 V84 V100 Z"
        fill={`url(#${uid}-calvi-mur)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <path
        d="M44 92 H124 M44 96 H124"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
        opacity="0.5"
      />
      <g fill="var(--color-jour-eau-profonde)" opacity="0.8">
        <rect x="56.5" y="86" width="1.5" height="5" rx="0.5" />
        <rect x="101.5" y="86" width="1.5" height="5" rx="0.5" />
        <rect x="113.5" y="86" width="1.5" height="5" rx="0.5" />
      </g>
      <path
        d="M80 100 V92 Q80 86 86 84 Q92 86 92 92 V100 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.7"
      />
      <path
        d="M82 100 V93 Q82 88.5 86 87 Q90 88.5 90 93 V100 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.35"
      />
      <path
        d="M83.5 86 V100 M86 86 V100 M88.5 86 V100"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.4"
        opacity="0.7"
      />
      <circle cx="86" cy="80" r="4" fill="var(--color-jour-soleil)" opacity="0.22" />
      <circle cx="86" cy="80" r="1.3" fill="var(--color-medal-or)" />

      {/* Tour ronde à drapeau et tour de guet */}
      <path
        d="M50 98 V54 H54 V50 H58 V54 H62 V50 H66 V54 H70 V50 H72 V98 Z"
        fill={`url(#${uid}-calvi-mur)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <rect x="64" y="57" width="8" height="40" fill="var(--color-jour-ombre)" opacity="0.1" />
      <rect
        x="59.5"
        y="62"
        width="1.6"
        height="7"
        rx="0.8"
        fill="var(--color-jour-eau-profonde)"
        opacity="0.8"
      />
      <rect
        x="59.5"
        y="78"
        width="1.6"
        height="6"
        rx="0.8"
        fill="var(--color-jour-eau-profonde)"
        opacity="0.8"
      />
      <line x1="61" y1="50" x2="61" y2="34" stroke="var(--color-brass-deep)" strokeWidth="0.7" />
      <polygon
        points="61,34 74,37.5 61,41"
        fill="var(--color-jour-terre)"
        stroke="var(--color-medal-or)"
        strokeWidth="0.3"
      />
      <path
        d="M110 98 V68 H112 V64 H115 V68 H118 V64 H120 V98 Z"
        fill={`url(#${uid}-calvi-mur)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <rect
        x="113.5"
        y="72"
        width="1.4"
        height="6"
        rx="0.7"
        fill="var(--color-jour-eau-profonde)"
        opacity="0.8"
      />

      {/* Mer au premier plan et écume */}
      <path
        d="M0 192 Q30 186 60 192 T120 192 T180 190 L200 188 V280 H0 Z"
        fill={`url(#${uid}-calvi-mer)`}
      />
      <path
        d="M0 192 Q30 186 60 192 T120 192 T180 190 L200 188"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.8"
        opacity="0.7"
      />
      <g fill="none" stroke="var(--color-jour-eau-profonde)" strokeWidth="0.7" opacity="0.28">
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
        opacity="0.65"
      />
      <rect
        x="8"
        y="8"
        width="184"
        height="264"
        fill="none"
        stroke="var(--color-verdigris)"
        strokeWidth="0.5"
        opacity="0.65"
      />
      <path
        d="M8 14 V9 H13 V14 H17 V9 H22 V14 H26 V9 H31 V14 H35 V9 H40 V14 H44 V9 H49 V14 H53 V9 H58 V14 H62 V9 H67 V14 H71 V9 H76 V14 H80 V9 H85 V14 H89 V9 H94 V14 H98 V9 H103 V14 H107 V9 H112 V14 H116 V9 H121 V14 H125 V9 H130 V14 H134 V9 H139 V14 H143 V9 H148 V14 H152 V9 H157 V14 H161 V9 H166 V14 H170 V9 H175 V14 H179 V9 H184 V14 H188 V9 H192 V14"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.7"
        opacity="0.55"
      />
      <g
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.55"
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
          opacity="0.35"
        />
        <path
          d="M0 212 Q10 207 20 212 T40 212 T60 212 T80 212 T100 212 T120 212 T140 212 T160 212 T180 212 T200 212"
          stroke="var(--color-brass)"
          opacity="0.22"
        />
      </g>
    </>
  );
}

/* ── 3. Cathédrale de Strasbourg — flèche unique, grès rose, dentelles ───── */

export function CathedraleStrasbourgDayArt() {
  const uid = useId().replace(/:/g, '');
  return (
    <>
      <defs>
        <linearGradient
          id={`${uid}-strasbourg-jour`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="0"
          y2="280"
        >
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.28" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.5" stopColor="var(--color-jour-horizon)" />
          <stop offset="0.68" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-strasbourg-gres`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="50"
          x2="0"
          y2="190"
        >
          <stop offset="0" stopColor="var(--color-vellum)" />
          <stop offset="0.4" stopColor="var(--color-jour-pierre)" />
          <stop offset="0.75" stopColor="var(--color-jour-terre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-strasbourg-fleche`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="14"
          x2="0"
          y2="76"
        >
          <stop offset="0" stopColor="var(--color-jour-pierre)" />
          <stop offset="0.35" stopColor="var(--color-jour-soleil-pale)" />
          <stop offset="0.75" stopColor="var(--color-jour-terre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
        </linearGradient>
        <linearGradient id={`${uid}-strasbourg-verre`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-verdigris)" />
          <stop offset="0.55" stopColor="var(--color-indigo)" />
          <stop offset="1" stopColor="var(--color-oxide)" />
        </linearGradient>
        <linearGradient id={`${uid}-strasbourg-sol`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-pierre)" />
          <stop offset="0.4" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <radialGradient id={`${uid}-strasbourg-lueur`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="var(--color-jour-soleil)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Jour rhénan, soleil, nuages et halo de la flèche */}
      <rect width="200" height="280" fill={`url(#${uid}-strasbourg-jour)`} />
      <circle cx="164" cy="40" r="20" fill={`url(#${uid}-strasbourg-lueur)`} opacity="0.85" />
      <circle cx="164" cy="40" r="8" fill="var(--color-jour-soleil)" />
      <circle cx="164" cy="40" r="4.5" fill="var(--color-jour-soleil-pale)" opacity="0.9" />
      <g fill="var(--color-vellum)" opacity="0.8">
        <ellipse cx="38" cy="26" rx="15" ry="3.8" />
        <ellipse cx="48" cy="22" rx="10" ry="3.4" />
        <ellipse cx="28" cy="23" rx="8" ry="2.8" />
        <ellipse cx="76" cy="42" rx="14" ry="3.2" />
        <ellipse cx="84" cy="38" rx="8" ry="2.8" />
        <ellipse cx="112" cy="24" rx="11" ry="2.8" />
        <ellipse cx="186" cy="66" rx="10" ry="2.6" />
        <ellipse cx="18" cy="72" rx="11" ry="2.8" />
        <ellipse cx="118" cy="74" rx="12" ry="2.8" />
      </g>
      <g fill="var(--color-jour-brume)" opacity="0.5">
        <ellipse cx="42" cy="29" rx="12" ry="2.2" />
        <ellipse cx="80" cy="45" rx="10" ry="2" />
      </g>
      <circle cx="131" cy="58" r="30" fill={`url(#${uid}-strasbourg-lueur)`} opacity="0.35" />

      {/* Cigognes stylisées */}
      <g transform="translate(24 42) scale(0.95)" fill="var(--color-jour-ombre)" opacity="0.65">
        <path d="M0 14 C6 9 14 9 20 11 L30 8 L21 13 C18 17 10 20 4 17 L-4 26 L1 15 Z" />
        <path d="M8 11 C6 0 -2 -4 -8 -6 C-2 0 0 6 2 11 Z" />
      </g>
      <g transform="translate(44 24) scale(0.6)" fill="var(--color-jour-ombre)" opacity="0.55">
        <path d="M0 14 C6 9 14 9 20 11 L30 8 L21 13 C18 17 10 20 4 17 L-4 26 L1 15 Z" />
        <path d="M8 11 C6 0 -2 -4 -8 -6 C-2 0 0 6 2 11 Z" />
      </g>

      {/* Ornement : arcs brisés, remplages et quatrefeuilles d'angle */}
      <rect
        x="4.5"
        y="4.5"
        width="191"
        height="271"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.8"
        opacity="0.6"
      />
      <rect
        x="9"
        y="9"
        width="182"
        height="262"
        fill="none"
        stroke="var(--color-verdigris)"
        strokeWidth="0.5"
        opacity="0.55"
      />
      <path
        d="M16 13 Q18.5 7 23 4 Q27.5 7 30 13 Q32.5 7 37 4 Q41.5 7 44 13 Q46.5 7 51 4 Q55.5 7 58 13 Q60.5 7 65 4 Q69.5 7 72 13 Q74.5 7 79 4 Q83.5 7 86 13 Q88.5 7 93 4 Q97.5 7 100 13 Q102.5 7 107 4 Q111.5 7 114 13 Q116.5 7 121 4 Q125.5 7 128 13 Q130.5 7 135 4 Q139.5 7 142 13 Q144.5 7 149 4 Q153.5 7 156 13 Q158.5 7 163 4 Q167.5 7 170 13 Q172.5 7 177 4 Q181.5 7 184 13"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.7"
        opacity="0.55"
      />
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.7" opacity="0.6">
        <circle cx="22" cy="27.5" r="2.8" />
        <circle cx="19.5" cy="32" r="2.8" />
        <circle cx="24.5" cy="32" r="2.8" />
        <circle cx="178" cy="27.5" r="2.8" />
        <circle cx="175.5" cy="32" r="2.8" />
        <circle cx="180.5" cy="32" r="2.8" />
      </g>
      <g fill="var(--color-jour-terre)" opacity="0.7">
        <circle cx="22" cy="30.5" r="1" />
        <circle cx="178" cy="30.5" r="1" />
      </g>

      {/* Tour gauche et son plateau à balustrade */}
      <rect
        x="52"
        y="90"
        width="30"
        height="98"
        fill={`url(#${uid}-strasbourg-gres)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <rect
        x="50"
        y="86"
        width="34"
        height="6"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M54 86 V80 Q55.5 77 57 80 V86 M60 86 V80 Q61.5 77 63 80 V86 M66 86 V80 Q67.5 77 69 80 V86 M72 86 V80 Q73.5 77 75 80 V86 M78 86 V80 Q79.5 77 81 80 V86"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.6"
        opacity="0.85"
      />
      <polygon
        points="50,86 52,70 54,86"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <polygon
        points="80,86 82,70 84,86"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <path
        d="M52 100 H82 M52 140 H82 M52 174 H82"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.6"
      />
      <path
        d="M58 128 V102 Q60.5 94 63 102 V128 Z M70 128 V102 Q72.5 94 75 102 V128 Z M58 170 V144 Q60.5 136 63 144 V170 Z M70 170 V144 Q72.5 136 75 144 V170 Z"
        fill={`url(#${uid}-strasbourg-verre)`}
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.6"
        opacity="0.9"
      />
      <path
        d="M60.5 100 V126 M72.5 100 V126 M60.5 142 V168 M72.5 142 V168"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.4"
        opacity="0.6"
      />

      {/* Tour de la flèche unique */}
      <rect
        x="114"
        y="76"
        width="34"
        height="112"
        fill={`url(#${uid}-strasbourg-gres)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <rect x="114" y="76" width="5" height="112" fill="var(--color-jour-ombre)" opacity="0.14" />
      <rect x="143" y="76" width="5" height="112" fill="var(--color-jour-ombre)" opacity="0.14" />
      <path
        d="M114 96 H148 M114 142 H148 M114 162 H148"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
        opacity="0.6"
      />
      <path
        d="M123 130 V104 Q125.5 96 128 104 V130 Z M134 130 V104 Q136.5 96 139 104 V130 Z"
        fill={`url(#${uid}-strasbourg-verre)`}
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.7"
        opacity="0.9"
      />
      <rect x="114" y="142" width="34" height="8" fill="var(--color-jour-terre)" opacity="0.45" />
      <g fill="none" stroke="var(--color-vellum)" strokeWidth="0.6" opacity="0.8">
        <circle cx="119" cy="146" r="2.2" />
        <circle cx="127" cy="146" r="2.2" />
        <circle cx="135" cy="146" r="2.2" />
        <circle cx="143" cy="146" r="2.2" />
      </g>
      <path
        d="M123 182 V158 Q125.5 150 128 158 V182 Z M134 182 V158 Q136.5 150 139 158 V182 Z"
        fill={`url(#${uid}-strasbourg-verre)`}
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.6"
        opacity="0.9"
      />

      {/* Flèche vertigineuse à crochets et dentelles */}
      <polygon
        points="117,76 131,14 145,76"
        fill={`url(#${uid}-strasbourg-fleche)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.8"
      />
      <path
        d="M131 26 L126 48 L131 56 L136 48 Z M131 62 V76"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.6"
        opacity="0.75"
      />
      <circle
        cx="131"
        cy="66"
        r="2.8"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.5"
        opacity="0.7"
      />
      <g fill="var(--color-jour-terre)" stroke="var(--color-vellum)" strokeWidth="0.3">
        <circle cx="128.2" cy="26.4" r="1.3" />
        <circle cx="126.1" cy="35.7" r="1.3" />
        <circle cx="124" cy="45" r="1.3" />
        <circle cx="121.9" cy="54.3" r="1.3" />
        <circle cx="119.8" cy="63.6" r="1.3" />
        <circle cx="133.8" cy="26.4" r="1.3" />
        <circle cx="135.9" cy="35.7" r="1.3" />
        <circle cx="138" cy="45" r="1.3" />
        <circle cx="140.1" cy="54.3" r="1.3" />
        <circle cx="142.2" cy="63.6" r="1.3" />
      </g>
      <line x1="131" y1="14" x2="131" y2="7" stroke="var(--color-brass-deep)" strokeWidth="0.8" />
      <line x1="127" y1="9" x2="135" y2="9" stroke="var(--color-brass-deep)" strokeWidth="0.6" />
      <circle cx="131" cy="6" r="1.4" fill="var(--color-medal-or)" />
      <polygon
        points="114,76 117,58 120,76"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <polygon
        points="142,76 145,58 148,76"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />

      {/* Nef centrale, gable, rosace et portails */}
      <rect
        x="78"
        y="118"
        width="44"
        height="70"
        fill={`url(#${uid}-strasbourg-gres)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="78,118 100,94 122,118"
        fill={`url(#${uid}-strasbourg-gres)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.7"
      />
      <g fill="var(--color-jour-terre)">
        <circle cx="84" cy="111" r="1" />
        <circle cx="90" cy="105" r="1" />
        <circle cx="96" cy="99" r="1" />
        <circle cx="116" cy="111" r="1" />
        <circle cx="110" cy="105" r="1" />
        <circle cx="104" cy="99" r="1" />
      </g>
      <circle
        cx="100"
        cy="110"
        r="3.5"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
      />
      <circle cx="100" cy="134" r="26" fill={`url(#${uid}-strasbourg-lueur)`} opacity="0.5" />
      <circle
        cx="100"
        cy="134"
        r="12"
        fill={`url(#${uid}-strasbourg-verre)`}
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.8"
      />
      <circle
        cx="100"
        cy="134"
        r="14.5"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="1.1"
      />
      <path
        d="M100 134 L112 134 M100 134 L108.5 142.5 M100 134 L100 146 M100 134 L91.5 142.5 M100 134 L88 134 M100 134 L91.5 125.5 M100 134 L100 122 M100 134 L108.5 125.5"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
        opacity="0.85"
      />
      <circle cx="100" cy="134" r="3" fill="var(--color-medal-or)" />
      <circle cx="100" cy="129.5" r="1.7" fill="var(--color-verdigris)" />
      <circle cx="103.2" cy="131.8" r="1.7" fill="var(--color-medal-or)" />
      <circle cx="103.2" cy="136.2" r="1.7" fill="var(--color-oxide)" />
      <circle cx="100" cy="138.5" r="1.7" fill="var(--color-verdigris)" />
      <circle cx="96.8" cy="136.2" r="1.7" fill="var(--color-medal-or)" />
      <circle cx="96.8" cy="131.8" r="1.7" fill="var(--color-oxide)" />

      <rect
        x="84"
        y="152"
        width="32"
        height="7"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M89.3 159 V154 Q90.6 151.5 92 154 V159 M92 152.5 H108 M101.3 159 V154 Q102.6 151.5 104 154 V159"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.5"
        opacity="0.8"
      />
      <path
        d="M88 186 V174 Q88 164 100 158 Q112 164 112 174 V186"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="1"
      />
      <path
        d="M90 186 V175 Q90 167 100 162 Q110 167 110 175 V186"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.8"
      />
      <path
        d="M91 186 V176 Q91 168 100 164 Q109 168 109 176 V186 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M94 186 V177 Q94 171 100 168 Q106 171 106 177 V186 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.4"
      />
      <path
        d="M100 168 V186"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
        opacity="0.85"
      />
      <circle
        cx="100"
        cy="170.5"
        r="2.2"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
        opacity="0.85"
      />
      <path
        d="M81 186 V180 Q84.5 174 88 180 V186 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <path
        d="M112 186 V180 Q115.5 174 119 180 V186 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <path
        d="M84.5 176 V186 M115.5 176 V186"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.4"
        opacity="0.6"
      />

      {/* Parvis clair, reflet et marches */}
      <rect x="0" y="186" width="200" height="94" fill={`url(#${uid}-strasbourg-sol)`} />
      <ellipse cx="100" cy="188" rx="64" ry="3.4" fill="var(--color-jour-ombre)" opacity="0.1" />
      <path
        d="M0 186 H200 M42 190 H158 M48 193 H152"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
        opacity="0.45"
      />
      <g fill="var(--color-jour-soleil)" opacity="0.22">
        <ellipse cx="100" cy="200" rx="30" ry="1.6" />
        <ellipse cx="100" cy="207" rx="20" ry="1.5" />
        <ellipse cx="100" cy="215" rx="11" ry="1.2" />
      </g>
    </>
  );
}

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

/* ── 6. Mont-Saint-Michel — îlot pyramidal, abbaye et baie au grand jour ─── */

export function MontSaintMichelDayArt() {
  const uid = useId().replace(/:/g, '');
  return (
    <>
      <defs>
        <linearGradient
          id={`${uid}-msm-ciel`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="0"
          x2="0"
          y2="170"
        >
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.45" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.78" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-msm-baie`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="150"
          x2="0"
          y2="280"
        >
          <stop offset="0" stopColor="var(--color-jour-eau)" />
          <stop offset="0.28" stopColor="var(--color-jour-eau)" />
          <stop offset="0.52" stopColor="var(--color-jour-eau-profonde)" />
          <stop offset="0.72" stopColor="var(--color-jour-eau)" />
          <stop offset="0.88" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-msm-rocher`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="104"
          x2="0"
          y2="194"
        >
          <stop offset="0" stopColor="var(--color-jour-pierre)" />
          <stop offset="0.25" stopColor="var(--color-jour-soleil-pale)" />
          <stop offset="0.55" stopColor="var(--color-jour-terre)" />
          <stop offset="0.82" stopColor="var(--color-jour-pierre-ombre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
        </linearGradient>
        <linearGradient
          id={`${uid}-msm-abbaye`}
          gradientUnits="userSpaceOnUse"
          x1="0"
          y1="34"
          x2="0"
          y2="112"
        >
          <stop offset="0" stopColor="var(--color-vellum)" />
          <stop offset="0.55" stopColor="var(--color-jour-pierre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
        </linearGradient>
        <radialGradient id={`${uid}-msm-halo`} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.9" />
          <stop offset="0.5" stopColor="var(--color-jour-soleil)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Ciel clair, soleil, nuages et halo de l'abbaye */}
      <rect width="200" height="280" fill={`url(#${uid}-msm-ciel)`} />
      <circle cx="162" cy="38" r="20" fill={`url(#${uid}-msm-halo)`} opacity="0.85" />
      <circle cx="162" cy="38" r="8" fill="var(--color-jour-soleil)" />
      <circle cx="162" cy="38" r="4.5" fill="var(--color-jour-soleil-pale)" opacity="0.9" />
      <g fill="var(--color-vellum)" opacity="0.8">
        <ellipse cx="38" cy="26" rx="15" ry="3.6" />
        <ellipse cx="48" cy="22" rx="10" ry="3.2" />
        <ellipse cx="28" cy="23" rx="8" ry="2.6" />
        <ellipse cx="96" cy="42" rx="14" ry="3.2" />
        <ellipse cx="104" cy="38" rx="8" ry="2.8" />
        <ellipse cx="68" cy="62" rx="12" ry="2.8" />
        <ellipse cx="126" cy="62" rx="11" ry="2.6" />
        <ellipse cx="14" cy="70" rx="10" ry="2.4" />
      </g>
      <g fill="var(--color-jour-brume)" opacity="0.5">
        <ellipse cx="42" cy="29" rx="12" ry="2.2" />
        <ellipse cx="100" cy="45" rx="10" ry="2" />
      </g>
      <circle cx="100" cy="76" r="36" fill={`url(#${uid}-msm-halo)`} opacity="0.45" />

      {/* Mouettes */}
      <g
        fill="none"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.9"
        strokeLinecap="round"
        opacity="0.7"
      >
        <path d="M30 52 Q34 47 38 52 Q42 47 46 52" />
        <path d="M58 38 Q61 34.5 64 38 Q67 34.5 70 38" />
        <path d="M148 68 Q152 63 156 68 Q160 63 164 68" />
        <path d="M18 92 Q21 89 24 92 Q27 89 30 92" />
      </g>

      {/* Baie, vagues, sable clair et reflets doux */}
      <rect x="0" y="150" width="200" height="130" fill={`url(#${uid}-msm-baie)`} />
      <path
        d="M0 152 Q40 149 80 151 T160 150 T200 152 V158 H0 Z"
        fill="var(--color-jour-eau)"
        opacity="0.45"
      />
      <path
        d="M0 184 Q40 180 78 185 Q110 189 140 184 Q172 180 200 185 V196 Q168 191 138 196 Q104 201 70 195 Q36 190 0 196 Z"
        fill="var(--color-jour-horizon)"
        opacity="0.45"
      />
      <path
        d="M0 204 Q50 198 100 204 T200 203 V280 H0 Z"
        fill="var(--color-jour-pierre)"
        opacity="0.3"
      />
      <g fill="none" strokeWidth="0.7">
        <path
          d="M0 164 Q25 158 50 164 T100 164 T150 164 T200 164"
          stroke="var(--color-vellum)"
          opacity="0.45"
        />
        <path
          d="M0 176 Q25 170 50 176 T100 176 T150 176 T200 176"
          stroke="var(--color-jour-eau-profonde)"
          opacity="0.3"
        />
        <path
          d="M0 196 C 40 190, 70 192, 100 196 S 160 202, 200 194"
          stroke="var(--color-jour-eau-profonde)"
          opacity="0.3"
        />
        <path
          d="M0 206 C 50 199, 90 202, 120 206 S 175 210, 200 204"
          stroke="var(--color-vellum)"
          opacity="0.5"
        />
        <path
          d="M0 224 C 60 216, 100 220, 140 224 S 185 228, 200 222"
          stroke="var(--color-jour-eau-profonde)"
          opacity="0.2"
        />
      </g>

      {/* Reflets du mont sur la grève */}
      <g fill="var(--color-jour-soleil)" opacity="0.25">
        <ellipse cx="100" cy="197" rx="44" ry="1.6" />
        <ellipse cx="100" cy="203" rx="36" ry="1.8" />
        <ellipse cx="100" cy="210" rx="26" ry="1.6" />
        <ellipse cx="100" cy="218" rx="16" ry="1.4" />
      </g>
      <ellipse cx="100" cy="226" rx="8" ry="1.2" fill="var(--color-jour-brume)" opacity="0.6" />

      {/* Rocher pyramidal */}
      <path
        d="M26 190 L38 174 L48 158 L58 142 L68 126 L76 116 L84 108 L116 108 L124 116 L134 130 L144 146 L154 162 L168 176 L178 190 Q150 192 122 190 Q100 193 78 191 Q52 193 26 190 Z"
        fill={`url(#${uid}-msm-rocher)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
      />
      <path
        d="M116 108 L124 116 L134 130 L144 146 L154 162 L168 176 L178 190 L156 192 L142 166 L128 138 L116 118 Z"
        fill="var(--color-jour-ombre)"
        opacity="0.18"
      />
      <path
        d="M26 190 L38 174 L48 158 L58 142 L68 126 L76 116 L84 108 L92 112 L82 124 L72 140 L62 156 L50 174 L40 188 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.4"
      />
      <path
        d="M48 158 L58 142 L68 126 L76 116 L84 108"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.8"
        opacity="0.7"
      />
      <g fill="none" stroke="var(--color-jour-ombre)" strokeWidth="0.6" opacity="0.4">
        <path d="M42 168 L58 146" />
        <path d="M52 178 L70 150" />
        <path d="M64 184 L82 154" />
        <path d="M80 188 L96 160" />
        <path d="M130 160 L142 148" />
        <path d="M138 174 L150 164" />
        <path d="M146 184 L158 176" />
        <path d="M94 118 L108 112" />
      </g>
      <circle cx="100" cy="76" r="20" fill={`url(#${uid}-msm-halo)`} opacity="0.4" />

      {/* Abbaye au sommet : église basse, nef, tour et flèche */}
      <rect
        x="78"
        y="88"
        width="4"
        height="20"
        fill={`url(#${uid}-msm-abbaye)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <rect
        x="118"
        y="88"
        width="4"
        height="20"
        fill={`url(#${uid}-msm-abbaye)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <polygon
        points="77.5,88 80,76 82.5,88"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <polygon
        points="117.5,88 120,76 122.5,88"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <path
        d="M88 78 Q84 80 80 88 M112 78 Q116 80 120 88"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.8"
      />
      <rect
        x="82"
        y="88"
        width="36"
        height="20"
        fill={`url(#${uid}-msm-abbaye)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.7"
      />
      <path
        d="M84 91 H116 M84 94 H116 M88 88 V108 M94 88 V108 M106 88 V108 M112 88 V108"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
        opacity="0.5"
      />
      <path
        d="M87 106 V98 Q89 92 91 98 V106 Z M109 106 V98 Q111 92 113 98 V106 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M98 106 V97 Q100 91 102 97 V106 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <circle cx="100" cy="101" r="1.4" fill="var(--color-jour-soleil-pale)" opacity="0.8" />
      <circle cx="89" cy="101" r="1" fill="var(--color-jour-soleil-pale)" opacity="0.7" />
      <circle cx="111" cy="101" r="1" fill="var(--color-jour-soleil-pale)" opacity="0.7" />
      <rect
        x="88"
        y="74"
        width="24"
        height="14"
        fill={`url(#${uid}-msm-abbaye)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
      />
      <rect
        x="90"
        y="78"
        width="20"
        height="6"
        fill="var(--color-jour-eau-profonde)"
        opacity="0.75"
      />
      <path
        d="M94 78 V84 M98 78 V84 M102 78 V84 M106 78 V84"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
      />
      <rect
        x="95"
        y="60"
        width="10"
        height="14"
        fill={`url(#${uid}-msm-abbaye)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
      />
      <path
        d="M97.5 68 V64 Q98 62 99 64 V68 M101 68 V64 Q102 62 102.5 64 V68"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.35"
      />
      <polygon
        points="95,60 100,40 105,60"
        fill={`url(#${uid}-msm-abbaye)`}
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
      />
      <line x1="100" y1="40" x2="100" y2="33" stroke="var(--color-brass-deep)" strokeWidth="0.7" />
      <line
        x1="97"
        y1="35.5"
        x2="103"
        y2="35.5"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <circle cx="100" cy="31.5" r="1.2" fill="var(--color-medal-or)" />
      <g fill="var(--color-jour-terre)" stroke="var(--color-vellum)" strokeWidth="0.3">
        <circle cx="98" cy="55" r="0.9" />
        <circle cx="99" cy="49" r="0.9" />
        <circle cx="102" cy="55" r="0.9" />
        <circle cx="101" cy="49" r="0.9" />
      </g>

      {/* Remparts, maisons du village, tours et châtelet d'entrée */}
      <path
        d="M42 174 L48 162 L58 148 L70 136 L84 130 L84 140 L72 148 L62 160 L52 174 L46 180 Z"
        fill="var(--color-vellum)"
        opacity="0.95"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <path
        d="M158 174 L152 162 L142 148 L130 136 L116 130 L116 140 L128 148 L138 160 L148 174 L154 180 Z"
        fill="var(--color-jour-pierre)"
        opacity="0.95"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <rect
        x="62"
        y="148"
        width="12"
        height="14"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="60,148 68,140 76,148"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <circle cx="68" cy="154" r="1.3" fill="var(--color-jour-eau-profonde)" opacity="0.8" />
      <rect
        x="74"
        y="142"
        width="12"
        height="18"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="72,142 80,134 88,142"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <g fill="var(--color-jour-eau-profonde)" opacity="0.8">
        <circle cx="78" cy="148" r="1" />
        <circle cx="84" cy="148" r="1" />
        <circle cx="81" cy="155" r="1" />
      </g>
      <rect
        x="56"
        y="156"
        width="10"
        height="12"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="54,156 61,149 68,156"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <circle cx="61" cy="162" r="1" fill="var(--color-jour-eau-profonde)" opacity="0.8" />
      <rect
        x="114"
        y="142"
        width="12"
        height="18"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="112,142 120,134 128,142"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <g fill="var(--color-jour-eau-profonde)" opacity="0.8">
        <circle cx="118" cy="148" r="1" />
        <circle cx="124" cy="148" r="1" />
        <circle cx="121" cy="155" r="1" />
      </g>
      <rect
        x="126"
        y="148"
        width="12"
        height="14"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="124,148 132,140 140,148"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <circle cx="132" cy="154" r="1.3" fill="var(--color-jour-eau-profonde)" opacity="0.8" />
      <rect
        x="136"
        y="156"
        width="10"
        height="12"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.4"
      />
      <polygon
        points="134,156 141,149 148,156"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.3"
      />
      <circle cx="141" cy="162" r="1" fill="var(--color-jour-eau-profonde)" opacity="0.8" />
      <rect
        x="46"
        y="152"
        width="10"
        height="20"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <polygon
        points="44,152 51,140 58,152"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <rect
        x="50"
        y="159"
        width="1.2"
        height="5"
        fill="var(--color-jour-eau-profonde)"
        opacity="0.8"
      />
      <circle cx="51" cy="166" r="1" fill="var(--color-jour-soleil-pale)" opacity="0.85" />
      <rect
        x="144"
        y="152"
        width="10"
        height="22"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.5"
      />
      <polygon
        points="142,152 149,140 156,152"
        fill="var(--color-jour-terre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <rect
        x="148"
        y="160"
        width="1.2"
        height="5"
        fill="var(--color-jour-eau-profonde)"
        opacity="0.8"
      />
      <circle cx="149" cy="167" r="1" fill="var(--color-jour-soleil-pale)" opacity="0.85" />
      <path
        d="M88 180 V162 H91 V158 H96 V162 H100 V158 H105 V162 H109 V158 H114 V162 V180 Z"
        fill="var(--color-vellum)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
      />
      <path
        d="M96 180 V170 Q96 165 101 163 Q106 165 106 170 V180 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
      />
      <path
        d="M98 180 V171 Q98 167 101 165.5 Q104 167 104 171 V180 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.4"
      />
      <path
        d="M99 166 V176 M101 165.5 V176 M103 166 V176"
        fill="none"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.5"
        opacity="0.75"
      />
      <circle cx="101" cy="160" r="3.5" fill="var(--color-jour-soleil)" opacity="0.22" />
      <circle cx="101" cy="160" r="1.2" fill="var(--color-medal-or)" />

      {/* Ornement : coquille Saint-Jacques en fronton, filets et vagues latérales */}
      <rect
        x="4.5"
        y="4.5"
        width="191"
        height="271"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.8"
        opacity="0.6"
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
        d="M100 27 C93 26 87 22 88 17 C91 11 100 10 100 10 C100 10 109 11 112 17 C113 22 107 26 100 27 Z"
        fill="var(--color-jour-terre)"
        fillOpacity="0.18"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M100 26 L89.5 17 M100 26 L92 13.5 M100 26 L96 11 M100 26 L100 10.5 M100 26 L104 11 M100 26 L108 13.5 M100 26 L110.5 17"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.55"
        opacity="0.65"
      />
      <path
        d="M97 25.5 Q100 22.5 103 25.5"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.7"
      />
      <circle cx="100" cy="27" r="1.5" fill="var(--color-brass-deep)" opacity="0.7" />
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.6" opacity="0.45">
        <path d="M12 30 Q8 38 12 46 Q16 54 12 62 Q8 70 12 78 Q16 86 12 94 Q8 102 12 110 Q16 118 12 126 Q8 134 12 142 Q16 150 12 158 Q8 166 12 174 Q16 182 12 190 Q8 198 12 206 Q16 214 12 222 Q8 230 12 238" />
        <path d="M188 30 Q192 38 188 46 Q184 54 188 62 Q192 70 188 78 Q184 86 188 94 Q192 102 188 110 Q184 118 188 126 Q192 134 188 142 Q184 150 188 158 Q192 166 188 174 Q184 182 188 190 Q192 198 188 206 Q184 214 188 222 Q192 230 188 238" />
      </g>
      <path
        d="M0 206 Q10 200 20 206 T40 206 T60 206 T80 206 T100 206 T120 206 T140 206 T160 206 T180 206 T200 206"
        fill="none"
        stroke="var(--color-verdigris)"
        strokeWidth="0.7"
        opacity="0.3"
      />
    </>
  );
}
