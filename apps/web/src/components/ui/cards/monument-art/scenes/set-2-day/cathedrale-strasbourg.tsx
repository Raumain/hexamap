import { useId } from 'react';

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
