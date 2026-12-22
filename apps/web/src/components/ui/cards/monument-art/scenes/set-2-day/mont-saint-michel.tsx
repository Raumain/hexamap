import { useId } from 'react';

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
