import { useId } from 'react';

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
