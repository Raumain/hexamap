import { useId } from 'react';

/**
 * Planches nocturnes 13 à 18 du Patrimoine — « Les affiches du soir ».
 * Voir `types.ts` pour le contrat d'art (repère 200×280, aucun texte, jetons
 * uniquement). Chaque scène possède son fond, sa palette et son ornement.
 */

/* -------------------------------------------------------------------------- */
/* 13 — Abbaye aux Hommes (Caen) : pierre de Caen, arcs romans, vitraux chauds */
/* -------------------------------------------------------------------------- */

export function AbbayeAuxHommesArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const glow = `${uid}-moon`;
  const stone = `${uid}-stone`;
  const ground = `${uid}-ground`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-indigo)" />
          <stop offset="0.45" stopColor="var(--color-foil-deep)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <radialGradient id={glow} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-brass-pale)" stopOpacity="0.45" />
          <stop offset="1" stopColor="var(--color-indigo)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={stone} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-vellum)" />
          <stop offset="0.6" stopColor="var(--color-vellum-edge)" />
          <stop offset="1" stopColor="var(--color-brass)" />
        </linearGradient>
        <linearGradient id={ground} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-foil-deep)" />
          <stop offset="0.5" stopColor="var(--color-cabinet-sunk)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
      </defs>

      {/* Ciel nocturne et étoiles */}
      <rect width="200" height="280" fill={`url(#${sky})`} />
      <g fill="var(--color-vellum)" opacity="0.75">
        <circle cx="16" cy="34" r="1" />
        <circle cx="32" cy="48" r="0.8" />
        <circle cx="58" cy="38" r="1.1" />
        <circle cx="86" cy="56" r="0.9" />
        <circle cx="118" cy="36" r="1" />
        <circle cx="132" cy="64" r="0.7" />
        <circle cx="186" cy="30" r="1.1" />
        <circle cx="180" cy="74" r="0.8" />
        <circle cx="26" cy="74" r="0.9" />
        <circle cx="70" cy="70" r="0.6" />
        <circle cx="12" cy="104" r="0.8" />
        <circle cx="190" cy="110" r="0.7" />
        <circle cx="150" cy="88" r="0.7" />
      </g>
      <circle cx="164" cy="46" r="26" fill={`url(#${glow})`} />
      <circle cx="164" cy="46" r="12" fill="var(--color-brass-pale)" opacity="0.92" />
      <circle cx="160" cy="42" r="3" fill="var(--color-brass)" opacity="0.35" />
      <circle cx="168" cy="50" r="2" fill="var(--color-brass)" opacity="0.3" />

      {/* Collines lointaines */}
      <path
        d="M0 164 C 24 150 46 152 66 160 C 98 144 140 148 200 168 V198 H0 Z"
        fill="var(--color-foil-deep)"
        opacity="0.8"
      />

      {/* Clochers et nef : abbaye romane */}
      <path
        d="M40 88 L58 54 L76 88 Z"
        fill="var(--color-indigo)"
        stroke="var(--color-brass)"
        strokeWidth="1"
      />
      <path
        d="M122 88 L140 54 L158 88 Z"
        fill="var(--color-indigo)"
        stroke="var(--color-brass)"
        strokeWidth="1"
      />
      <path
        d="M58 54 V44 M53 49 H63 M140 54 V44 M135 49 H145"
        stroke="var(--color-brass-pale)"
        strokeWidth="1"
      />
      <path
        d="M44 88 H72 V194 H44 Z M126 88 H154 V194 H126 Z M72 130 H126 V194 H72 Z"
        fill={`url(#${stone})`}
        stroke="var(--color-brass-deep)"
        strokeWidth="0.9"
      />
      <path
        d="M68 130 L99 106 L130 130 Z"
        fill="var(--color-brass-deep)"
        stroke="var(--color-brass)"
        strokeWidth="1"
      />
      <path d="M99 106 V96 M94 101 H104" stroke="var(--color-brass-pale)" strokeWidth="1.1" />
      {/* Assises et contreforts */}
      <path
        d="M44 96 H72 M126 96 H154 M44 122 H72 M126 122 H154 M44 150 H72 M126 150 H154 M44 174 H72 M126 174 H154 M72 152 H126"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
        opacity="0.45"
      />
      <path
        d="M50 92 V190 M58 92 V190 M66 92 V190 M132 92 V190 M140 92 V190 M148 92 V190"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.3"
      />

      {/* Baies et rose : vitraux chauds */}
      <g fill="var(--color-medal-or)">
        <rect x="54" y="104" width="8" height="16" rx="4" opacity="0.92" />
        <rect x="54" y="138" width="8" height="14" rx="4" opacity="0.85" />
        <rect x="138" y="104" width="8" height="16" rx="4" opacity="0.92" />
        <rect x="138" y="138" width="8" height="14" rx="4" opacity="0.85" />
        <path
          d="M78 170 V156 Q81 152 84 156 V170 Z M114 170 V156 Q117 152 120 156 V170 Z"
          opacity="0.8"
        />
      </g>
      <g fill="var(--color-medal-or)" opacity="0.88">
        <circle cx="99" cy="144" r="9" />
      </g>
      <path
        d="M99 135 V153 M90 144 H108 M93 138 L105 150 M105 138 L93 150"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.7"
        opacity="0.6"
      />
      <circle cx="99" cy="144" r="2.2" fill="var(--color-brass-deep)" opacity="0.7" />

      {/* Portail et archivolte */}
      <path
        d="M90 194 V168 Q99 155 108 168 V194 Z"
        fill="var(--color-cabinet-sunk)"
        stroke="var(--color-brass-pale)"
        strokeWidth="1.2"
      />
      <path d="M93 194 V170 Q99 161 105 170 V194 Z" fill="var(--color-medal-or)" opacity="0.22" />

      {/* Cloître : arcades romanes au premier plan gauche */}
      <path
        d="M8 170 A6 6 0 0 1 20 170 V192 H8 Z M20 170 A6 6 0 0 1 32 170 V192 H20 Z M32 170 A6 6 0 0 1 44 170 V192 H32 Z"
        fill="var(--color-cabinet-sunk)"
        opacity="0.75"
      />
      <path
        d="M4 164 H46 M8 166 V192 M20 166 V192 M32 166 V192 M44 166 V192"
        stroke="var(--color-brass-pale)"
        strokeWidth="1"
      />
      <path
        d="M8 170 A6 6 0 0 1 20 170 M20 170 A6 6 0 0 1 32 170 M32 170 A6 6 0 0 1 44 170"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="1"
      />

      {/* Jardin sobre : ifs et buissons */}
      <path
        d="M162 194 C 158 176 160 152 165 140 C 170 154 172 176 169 194 Z"
        fill="var(--color-verdigris)"
        opacity="0.85"
        stroke="var(--color-foil-hi)"
        strokeWidth="0.5"
      />
      <path
        d="M181 194 C 176 170 178 148 183 136 C 188 150 190 172 187 194 Z"
        fill="var(--color-verdigris)"
        opacity="0.75"
      />
      <circle cx="174" cy="186" r="9" fill="var(--color-verdigris)" opacity="0.7" />
      <circle cx="190" cy="188" r="8" fill="var(--color-verdigris)" opacity="0.65" />

      {/* Sol nocturne, allée et pelouse */}
      <rect x="0" y="194" width="200" height="86" fill={`url(#${ground})`} />
      <rect x="0" y="194" width="200" height="8" fill="var(--color-verdigris)" opacity="0.35" />
      <path
        d="M92 194 C 88 208 76 230 60 250 H140 C 124 230 112 208 108 194 Z"
        fill="var(--color-brass-deep)"
        opacity="0.28"
      />
      <path d="M0 194 H200" stroke="var(--color-verdigris)" strokeWidth="1.2" opacity="0.7" />

      {/* Ornement : frise d'arcatures romanes et palmette de coin */}
      <g fill="none" stroke="var(--color-brass)" opacity="0.62">
        <path
          strokeWidth="1"
          d="M9 23 V16 A13 10 0 0 1 35 16 V23 M35 23 V16 A13 10 0 0 1 61 16 V23 M61 23 V16 A13 10 0 0 1 87 16 V23 M87 23 V16 A13 10 0 0 1 113 16 V23 M113 23 V16 A13 10 0 0 1 139 16 V23 M139 23 V16 A13 10 0 0 1 165 16 V23 M165 23 V16 A13 10 0 0 1 191 16 V23"
        />
        <path d="M8 27 H192" strokeWidth="0.8" opacity="0.7" />
      </g>
      <g fill="var(--color-brass-pale)" opacity="0.5">
        <path d="M14 48 C 10 42 10 34 14 30 C 18 34 18 42 14 48 Z" />
        <path d="M14 44 C 8 42 5 36 6 32 C 11 34 14 39 14 44 Z" />
        <path d="M14 44 C 20 42 23 36 22 32 C 17 34 14 39 14 44 Z" />
        <path d="M16 54 C 12 52 10 48 11 45 C 15 47 16 50 16 54 Z" />
      </g>
      <g transform="translate(200 0) scale(-1 1)" fill="var(--color-brass-pale)" opacity="0.5">
        <path d="M14 48 C 10 42 10 34 14 30 C 18 34 18 42 14 48 Z" />
        <path d="M14 44 C 8 42 5 36 6 32 C 11 34 14 39 14 44 Z" />
        <path d="M14 44 C 20 42 23 36 22 32 C 17 34 14 39 14 44 Z" />
        <path d="M16 54 C 12 52 10 48 11 45 C 15 47 16 50 16 54 Z" />
      </g>
      <path
        d="M7 34 V250 M193 34 V250"
        stroke="var(--color-brass)"
        strokeWidth="0.7"
        opacity="0.25"
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 14 — Dune du Pilat : diagonale de sable, océan, pinède, ciel lunaire       */
/* -------------------------------------------------------------------------- */

export function DuneDuPilatArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const moon = `${uid}-moon`;
  const sand = `${uid}-sand`;
  const ocean = `${uid}-ocean`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-indigo)" />
          <stop offset="0.55" stopColor="var(--color-foil-deep)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <radialGradient id={moon} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-brass-pale)" stopOpacity="0.5" />
          <stop offset="1" stopColor="var(--color-indigo)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={sand} x1="0.1" y1="0" x2="0.9" y2="1">
          <stop offset="0" stopColor="var(--color-brass-pale)" />
          <stop offset="0.35" stopColor="var(--color-medal-bronze)" />
          <stop offset="0.7" stopColor="var(--color-oxide)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <linearGradient id={ocean} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-metal-email)" />
          <stop offset="1" stopColor="var(--color-indigo)" />
        </linearGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-cabinet-sunk)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Ciel et lune */}
      <rect width="200" height="280" fill={`url(#${sky})`} />
      <g fill="var(--color-vellum)" opacity="0.75">
        <circle cx="18" cy="26" r="0.9" />
        <circle cx="40" cy="42" r="0.7" />
        <circle cx="58" cy="22" r="1.1" />
        <circle cx="86" cy="36" r="0.8" />
        <circle cx="112" cy="24" r="0.9" />
        <circle cx="128" cy="80" r="0.7" />
        <circle cx="184" cy="24" r="1" />
        <circle cx="174" cy="88" r="0.7" />
        <circle cx="14" cy="112" r="0.8" />
        <circle cx="150" cy="32" r="0.6" />
      </g>
      <circle cx="148" cy="54" r="32" fill={`url(#${moon})`} />
      <circle cx="148" cy="54" r="15" fill="var(--color-brass-pale)" opacity="0.95" />
      <circle cx="143" cy="49" r="3" fill="var(--color-brass)" opacity="0.35" />
      <circle cx="153" cy="59" r="2" fill="var(--color-brass)" opacity="0.3" />
      <circle cx="154" cy="47" r="1.4" fill="var(--color-brass)" opacity="0.28" />

      {/* Oiseaux */}
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.9" opacity="0.7">
        <path d="M58 78 Q62 73 66 78 Q70 73 74 78" />
        <path d="M80 64 Q83 60 86 64 Q89 60 92 64" />
        <path d="M96 84 Q99 80 102 84 Q105 80 108 84" />
        <path d="M116 46 Q119 43 122 46 Q125 43 128 46" />
      </g>

      {/* Océan à l'horizon gauche */}
      <rect x="0" y="168" width="126" height="40" fill={`url(#${ocean})`} />
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.8" opacity="0.55">
        <path d="M4 178 q6 -3 12 0 t12 0 t12 0 t12 0 t12 0 t12 0" />
        <path d="M0 186 q6 -3 12 0 t12 0 t12 0 t12 0 t12 0 t12 0 t12 0" />
        <path d="M10 194 q6 -3 12 0 t12 0 t12 0 t12 0 t12 0" />
      </g>
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.7" opacity="0.45">
        <path d="M18 173 q5 -2 10 0 t10 0 t10 0 t10 0" />
        <path d="M36 182 q5 -2 10 0 t10 0 t10 0" />
      </g>
      <path d="M0 168 H126" stroke="var(--color-brass-pale)" strokeWidth="0.6" opacity="0.4" />

      {/* Grande dune en diagonale */}
      <path
        d="M0 214 C 38 192 76 154 110 114 C 120 102 130 92 142 94 C 158 98 172 120 200 152 V280 H0 Z"
        fill={`url(#${sand})`}
      />
      <path
        d="M142 94 C 158 98 172 120 200 152 V280 H96 C 108 220 128 150 142 94 Z"
        fill="var(--color-oxide)"
        opacity="0.26"
      />
      <path
        d="M0 214 C 38 192 76 154 110 114 C 120 102 130 92 142 94 C 158 98 172 120 200 152"
        fill="none"
        stroke="var(--color-brass-pale)"
        strokeWidth="1.3"
        opacity="0.82"
      />
      <path
        d="M16 222 C 54 198 90 162 120 124"
        fill="none"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.8"
        opacity="0.35"
      />

      {/* Rides de sable et vent */}
      <g fill="none" strokeLinecap="round">
        <path
          d="M18 226 C 48 200 82 168 112 128"
          stroke="var(--color-oxide)"
          strokeWidth="1.1"
          opacity="0.5"
        />
        <path
          d="M34 232 C 64 206 96 176 128 138"
          stroke="var(--color-oxide)"
          strokeWidth="0.9"
          opacity="0.4"
        />
        <path
          d="M54 240 C 86 214 118 184 150 152"
          stroke="var(--color-brass-pale)"
          strokeWidth="0.9"
          opacity="0.32"
        />
        <path
          d="M6 206 q10 -6 18 -14 M26 196 q10 -7 18 -15 M48 178 q8 -7 15 -14 M70 158 q8 -8 15 -15 M92 136 q6 -9 13 -15"
          stroke="var(--color-brass-pale)"
          strokeWidth="0.8"
          opacity="0.45"
        />
        <path
          d="M118 208 q10 -6 18 -14 M142 184 q8 -7 15 -14 M164 162 q6 -8 13 -13 M130 150 q6 -8 11 -14"
          stroke="var(--color-oxide)"
          strokeWidth="0.8"
          opacity="0.4"
        />
      </g>
      {/* Pas dans le sable, le long de la crête */}
      <g fill="var(--color-oxide)" opacity="0.6">
        <ellipse cx="118" cy="160" rx="1.4" ry="2" />
        <ellipse cx="122" cy="149" rx="1.4" ry="2" />
        <ellipse cx="126" cy="138" rx="1.4" ry="2" />
        <ellipse cx="130" cy="127" rx="1.3" ry="1.9" />
        <ellipse cx="134" cy="116" rx="1.2" ry="1.8" />
        <circle cx="121" cy="157" r="0.9" opacity="0.7" />
        <circle cx="125" cy="135" r="0.9" opacity="0.7" />
        <circle cx="132" cy="113" r="0.9" opacity="0.7" />
      </g>

      {/* Pinède au pied gauche */}
      <g fill="var(--color-foil-deep)" stroke="var(--color-verdigris)" strokeWidth="0.5">
        <g transform="translate(10 216) scale(1.05)">
          <path d="M0 0 L-6 17 H-3 L-9 29 H9 L3 17 H6 Z" />
          <path d="M-1 29 V40 H1 V29 Z" />
        </g>
        <g transform="translate(24 216) scale(0.85)">
          <path d="M0 0 L-6 17 H-3 L-9 29 H9 L3 17 H6 Z" />
          <path d="M-1 29 V40 H1 V29 Z" />
        </g>
        <g transform="translate(37 215) scale(1.1)">
          <path d="M0 0 L-6 17 H-3 L-9 29 H9 L3 17 H6 Z" />
          <path d="M-1 29 V40 H1 V29 Z" />
        </g>
        <g transform="translate(52 214) scale(0.9)">
          <path d="M0 0 L-6 17 H-3 L-9 29 H9 L3 17 H6 Z" />
          <path d="M-1 29 V40 H1 V29 Z" />
        </g>
        <g transform="translate(66 212) scale(1)">
          <path d="M0 0 L-6 17 H-3 L-9 29 H9 L3 17 H6 Z" />
          <path d="M-1 29 V40 H1 V29 Z" />
        </g>
        <g transform="translate(82 210) scale(0.75)">
          <path d="M0 0 L-6 17 H-3 L-9 29 H9 L3 17 H6 Z" />
          <path d="M-1 29 V40 H1 V29 Z" />
        </g>
      </g>

      {/* Voile sombre sur la zone basse */}
      <rect x="0" y="200" width="200" height="80" fill={`url(#${fade})`} />

      {/* Ornement : lignes de vent, boucles et frise de vagues */}
      <g fill="none" stroke="var(--color-brass-pale)" strokeLinecap="round" opacity="0.42">
        <path d="M16 48 C 42 36 64 42 92 32 C 108 26 120 28 128 34" strokeWidth="1" />
        <path d="M26 60 C 48 52 70 56 96 46" strokeWidth="0.8" opacity="0.7" />
        <path d="M184 104 C 166 96 154 98 140 92" strokeWidth="0.8" opacity="0.7" />
        <path d="M16 48 C 8 50 4 42 10 38 C 16 34 22 40 16 44" strokeWidth="0.9" />
        <path d="M128 34 C 136 30 140 36 134 40" strokeWidth="0.8" />
      </g>
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.8" opacity="0.3">
        <path d="M8 252 q8 -7 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" />
        <path d="M0 264 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" />
        <path d="M12 248 C 4 250 2 240 10 238 C 16 236 18 244 12 246" />
        <path d="M188 248 C 196 250 198 240 190 238 C 184 236 182 244 188 246" />
      </g>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 15 — Phare de Cordouan : tour à étages, faisceaux, rocher, mer nocturne    */
/* -------------------------------------------------------------------------- */

export function PhareCordouanArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const glow = `${uid}-glow`;
  const stone = `${uid}-stone`;
  const sea = `${uid}-sea`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-indigo)" />
          <stop offset="0.5" stopColor="var(--color-foil-deep)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <radialGradient id={glow} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-medal-or)" stopOpacity="0.55" />
          <stop offset="0.45" stopColor="var(--color-brass)" stopOpacity="0.2" />
          <stop offset="1" stopColor="var(--color-indigo)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={stone} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-brass-pale)" />
          <stop offset="0.4" stopColor="var(--color-vellum)" />
          <stop offset="0.75" stopColor="var(--color-vellum-edge)" />
          <stop offset="1" stopColor="var(--color-brass-deep)" />
        </linearGradient>
        <linearGradient id={sea} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-metal-email)" />
          <stop offset="0.4" stopColor="var(--color-indigo)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
      </defs>

      {/* Ciel étoilé */}
      <rect width="200" height="280" fill={`url(#${sky})`} />
      <g fill="var(--color-vellum)" opacity="0.8">
        <circle cx="16" cy="30" r="1" />
        <circle cx="34" cy="52" r="0.7" />
        <circle cx="52" cy="22" r="1.1" />
        <circle cx="74" cy="40" r="0.8" />
        <circle cx="134" cy="20" r="1" />
        <circle cx="156" cy="46" r="0.7" />
        <circle cx="178" cy="26" r="1.1" />
        <circle cx="188" cy="64" r="0.7" />
        <circle cx="22" cy="82" r="0.8" />
        <circle cx="168" cy="106" r="0.7" />
        <circle cx="14" cy="122" r="0.6" />
        <circle cx="150" cy="72" r="0.6" />
      </g>

      {/* Faisceaux balayant la nuit */}
      <g>
        <path d="M95 80 L0 34 V88 Z" fill="var(--color-brass-pale)" opacity="0.1" />
        <path d="M95 80 L0 52 V70 Z" fill="var(--color-medal-or)" opacity="0.16" />
        <path d="M105 80 L200 34 V88 Z" fill="var(--color-brass-pale)" opacity="0.1" />
        <path d="M105 80 L200 52 V70 Z" fill="var(--color-medal-or)" opacity="0.16" />
      </g>
      <circle cx="100" cy="82" r="46" fill={`url(#${glow})`} />
      <circle
        cx="100"
        cy="82"
        r="17"
        fill="none"
        stroke="var(--color-medal-or)"
        strokeWidth="0.7"
        opacity="0.28"
      />

      {/* Rocher isolé */}
      <path
        d="M50 204 C 56 190 70 182 84 184 C 92 172 110 174 116 184 C 130 182 144 192 150 204 Z"
        fill="var(--color-oxide)"
        stroke="var(--color-brass-deep)"
        strokeWidth="1"
      />
      <path
        d="M60 199 C 72 191 88 189 98 191 M106 193 C 118 190 130 194 140 200"
        fill="none"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.8"
        opacity="0.32"
      />

      {/* Phare : soubassement, étages, galeries, lanterne */}
      <path
        d="M68 184 L76 150 H124 L132 184 Z"
        fill={`url(#${stone})`}
        stroke="var(--color-brass-deep)"
        strokeWidth="1"
      />
      <path
        d="M94 184 V172 Q100 165 106 172 V184 Z"
        fill="var(--color-cabinet-sunk)"
        stroke="var(--color-brass)"
        strokeWidth="0.8"
      />
      <path
        d="M70 176 H130 M73 162 H127"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.4"
      />
      <rect
        x="72"
        y="146"
        width="56"
        height="4"
        fill="var(--color-brass)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <path
        d="M80 148 L84 120 H116 L120 148 Z"
        fill={`url(#${stone})`}
        stroke="var(--color-brass-deep)"
        strokeWidth="0.9"
      />
      <path
        d="M84 122 V146 M90 122 V146 M110 122 V146 M116 122 V146 M82 134 H118"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.35"
      />
      <rect
        x="90"
        y="130"
        width="4"
        height="7"
        rx="2"
        fill="var(--color-medal-or)"
        opacity="0.85"
      />
      <rect
        x="106"
        y="136"
        width="4"
        height="7"
        rx="2"
        fill="var(--color-cabinet-sunk)"
        opacity="0.7"
      />
      <rect
        x="78"
        y="116"
        width="44"
        height="4"
        fill="var(--color-brass)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <rect
        x="74"
        y="112"
        width="52"
        height="4"
        fill="var(--color-brass-pale)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      {/* Balustrade de la seconde galerie */}
      <path
        d="M78 112 V107 M82 112 V107 M86 112 V107 M90 112 V107 M94 112 V107 M98 112 V107 M102 112 V107 M106 112 V107 M110 112 V107 M114 112 V107 M118 112 V107 M122 112 V107"
        stroke="var(--color-brass)"
        strokeWidth="0.8"
        opacity="0.75"
      />
      <path
        d="M86 114 L90 92 H110 L114 114 Z"
        fill={`url(#${stone})`}
        stroke="var(--color-brass-deep)"
        strokeWidth="0.9"
      />
      <path
        d="M91 94 V112 M109 94 V112 M96 104 H104"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.4"
      />
      <rect
        x="84"
        y="88"
        width="32"
        height="4"
        fill="var(--color-brass-pale)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <rect
        x="82"
        y="85"
        width="36"
        height="3"
        fill="var(--color-brass)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M86 85 V80 M90 85 V80 M94 85 V80 M98 85 V80 M102 85 V80 M106 85 V80 M110 85 V80 M114 85 V80"
        stroke="var(--color-brass)"
        strokeWidth="0.7"
        opacity="0.7"
      />
      {/* Lanterne et coupole */}
      <rect
        x="89"
        y="72"
        width="22"
        height="14"
        fill="var(--color-medal-or)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M94 72 V86 M100 72 V86 M106 72 V86 M89 79 H111"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        opacity="0.65"
      />
      <path
        d="M87 72 Q100 54 113 72 Z"
        fill="var(--color-verdigris)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.9"
      />
      <path
        d="M100 58 V72 M93 62 L98 72 M107 62 L102 72"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.5"
      />
      <path d="M100 58 V48" stroke="var(--color-brass)" strokeWidth="1" />
      <circle cx="100" cy="46" r="2" fill="var(--color-brass-pale)" />
      <circle cx="100" cy="82" r="4.5" fill="var(--color-brass-pale)" opacity="0.95" />
      <circle cx="100" cy="82" r="11" fill="var(--color-medal-or)" opacity="0.16" />

      {/* Mer et reflets */}
      <rect x="0" y="196" width="200" height="44" fill={`url(#${sea})`} />
      <path d="M0 196 H200" stroke="var(--color-verdigris)" strokeWidth="1" opacity="0.65" />
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.9" opacity="0.55">
        <path d="M0 203 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
        <path d="M0 212 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
        <path d="M0 224 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
      </g>
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.7" opacity="0.4">
        <path d="M14 208 q8 -3 16 0 t16 0 t16 0" />
        <path d="M118 206 q8 -3 16 0 t16 0 t16 0" />
        <path d="M132 219 q8 -3 16 0 t16 0 t16 0 t16 0" />
        <path d="M8 232 q8 -3 16 0 t16 0 t16 0" />
      </g>
      {/* Reflet de la lanterne sur l'eau */}
      <g stroke="var(--color-medal-or)" strokeLinecap="round">
        <path d="M94 203 H106" strokeWidth="1.5" opacity="0.55" />
        <path d="M95 208 H105" strokeWidth="1.3" opacity="0.45" />
        <path d="M96 214 H104" strokeWidth="1.1" opacity="0.36" />
        <path d="M97 221 H103" strokeWidth="1" opacity="0.28" />
        <path d="M98 229 H102" strokeWidth="0.9" opacity="0.2" />
      </g>

      {/* Voilier lointain */}
      <path
        d="M162 194 H184 L180 199 H166 Z"
        fill="var(--color-foil-deep)"
        stroke="var(--color-brass)"
        strokeWidth="0.7"
      />
      <path d="M173 194 V176" stroke="var(--color-brass)" strokeWidth="0.9" />
      <path d="M173 177 L182 192 H173 Z" fill="var(--color-vellum)" opacity="0.85" />
      <path d="M171 181 V192 H165 Z" fill="var(--color-vellum)" opacity="0.6" />
      <path
        d="M160 200 q9 -3 18 0 t18 0"
        fill="none"
        stroke="var(--color-verdigris)"
        strokeWidth="0.7"
        opacity="0.5"
      />

      {/* Fond sombre de la zone basse */}
      <rect x="0" y="238" width="200" height="42" fill="var(--color-cabinet-sunk)" opacity="0.9" />
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.7" opacity="0.22">
        <path d="M0 250 q10 -4 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
        <path d="M0 264 q10 -4 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
      </g>

      {/* Ornement : volutes classiques, arc de lumière, boucles de vagues */}
      <g fill="none" stroke="var(--color-brass)" strokeLinecap="round" opacity="0.5">
        <path
          d="M18 94 C 30 72 46 76 44 90 C 42 102 28 102 28 92 C 28 86 34 84 37 88"
          strokeWidth="1.1"
        />
        <path d="M24 100 C 30 106 38 108 46 108" strokeWidth="0.8" opacity="0.7" />
        <path
          d="M182 94 C 170 72 154 76 156 90 C 158 102 172 102 172 92 C 172 86 166 84 163 88"
          strokeWidth="1.1"
        />
        <path d="M176 100 C 170 106 162 108 154 108" strokeWidth="0.8" opacity="0.7" />
        <path d="M22 28 Q100 -6 178 28" strokeWidth="0.8" opacity="0.65" />
        <path d="M36 40 Q100 12 164 40" strokeWidth="0.6" opacity="0.5" />
      </g>
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.8" opacity="0.35">
        <path d="M10 252 C 20 244 32 246 34 254 C 36 260 28 262 26 256" />
        <path d="M190 252 C 180 244 168 246 166 254 C 164 260 172 262 174 256" />
        <path d="M46 258 q10 -5 20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
      </g>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 16 — Pont du Gard : trois rangs d'arches sur la rivière, pierre chaude     */
/* -------------------------------------------------------------------------- */

export function PontDuGardArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const glow = `${uid}-glow`;
  const stone = `${uid}-stone`;
  const water = `${uid}-water`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-indigo)" />
          <stop offset="0.55" stopColor="var(--color-foil-deep)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <radialGradient id={glow} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-medal-or)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--color-indigo)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={stone} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-brass-pale)" />
          <stop offset="0.4" stopColor="var(--color-brass)" />
          <stop offset="0.75" stopColor="var(--color-metal-cuivre)" />
          <stop offset="1" stopColor="var(--color-oxide)" />
        </linearGradient>
        <linearGradient id={water} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-metal-email)" />
          <stop offset="0.4" stopColor="var(--color-indigo)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-cabinet-sunk)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Ciel nocturne */}
      <rect width="200" height="280" fill={`url(#${sky})`} />
      <g fill="var(--color-vellum)" opacity="0.75">
        <circle cx="18" cy="34" r="0.9" />
        <circle cx="46" cy="24" r="0.7" />
        <circle cx="76" cy="38" r="1" />
        <circle cx="108" cy="26" r="0.8" />
        <circle cx="140" cy="40" r="0.9" />
        <circle cx="168" cy="22" r="1" />
        <circle cx="188" cy="50" r="0.7" />
        <circle cx="34" cy="54" r="0.6" />
        <circle cx="122" cy="56" r="0.6" />
        <circle cx="162" cy="62" r="0.7" />
      </g>
      <circle cx="100" cy="168" r="72" fill={`url(#${glow})`} />

      {/* Collines */}
      <path
        d="M0 172 C 22 158 44 156 66 166 C 88 158 112 160 140 168 C 164 160 182 162 200 170 V198 H0 Z"
        fill="var(--color-foil-deep)"
        stroke="var(--color-verdigris)"
        strokeWidth="0.6"
        opacity="0.9"
      />
      <path
        d="M0 184 C 30 174 60 178 92 184 C 130 176 168 180 200 186 V198 H0 Z"
        fill="var(--color-verdigris)"
        opacity="0.45"
      />

      {/* Aqueduc : corps de maçonnerie */}
      <rect x="4" y="82" width="192" height="110" fill={`url(#${stone})`} />
      {/* Rangs d'arches — ouvertures sombres */}
      <path
        d="M14 107 V96 a6 6 0 0 1 12 0 V107 Z M30 107 V96 a6 6 0 0 1 12 0 V107 Z M46 107 V96 a6 6 0 0 1 12 0 V107 Z M62 107 V96 a6 6 0 0 1 12 0 V107 Z M78 107 V96 a6 6 0 0 1 12 0 V107 Z M94 107 V96 a6 6 0 0 1 12 0 V107 Z M110 107 V96 a6 6 0 0 1 12 0 V107 Z M126 107 V96 a6 6 0 0 1 12 0 V107 Z M142 107 V96 a6 6 0 0 1 12 0 V107 Z M158 107 V96 a6 6 0 0 1 12 0 V107 Z M174 107 V96 a6 6 0 0 1 12 0 V107 Z"
        fill="var(--color-cabinet-sunk)"
        opacity="0.62"
      />
      <path
        d="M8 146 V128 a12 12 0 0 1 24 0 V146 Z M40 146 V128 a12 12 0 0 1 24 0 V146 Z M72 146 V128 a12 12 0 0 1 24 0 V146 Z M104 146 V128 a12 12 0 0 1 24 0 V146 Z M136 146 V128 a12 12 0 0 1 24 0 V146 Z M168 146 V128 a12 12 0 0 1 24 0 V146 Z"
        fill="var(--color-cabinet-sunk)"
        opacity="0.64"
      />
      <path
        d="M14 188 V162 a17 17 0 0 1 34 0 V188 Z M60 188 V162 a17 17 0 0 1 34 0 V188 Z M106 188 V162 a17 17 0 0 1 34 0 V188 Z M152 188 V162 a17 17 0 0 1 34 0 V188 Z"
        fill="var(--color-cabinet-sunk)"
        opacity="0.7"
      />
      {/* Corniches, parapet et assises */}
      <rect
        x="4"
        y="78"
        width="192"
        height="4"
        fill="var(--color-brass)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <rect
        x="4"
        y="108"
        width="192"
        height="3"
        fill="var(--color-brass-pale)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <rect
        x="4"
        y="148"
        width="192"
        height="3"
        fill="var(--color-brass-pale)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <rect x="4" y="188" width="192" height="4" fill="var(--color-brass-deep)" />
      <path
        d="M4 82 H196 M4 190 H196"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        opacity="0.7"
      />
      <g fill="none" stroke="var(--color-brass-deep)" strokeWidth="0.5" opacity="0.28">
        <path d="M4 90 H196 M4 101 H196 M4 118 H196 M4 128 H196 M4 138 H196 M4 158 H196 M4 168 H196 M4 178 H196" />
        <path d="M8 82 V108 M40 108 V148 M72 108 V148 M104 108 V148 M136 108 V148 M168 108 V148 M192 82 V108" />
      </g>
      {/* Rehauts de lumière sur les piles */}
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.7" opacity="0.35">
        <path d="M8 152 V186 M54 152 V186 M100 152 V186 M146 152 V186 M74 112 V144 M106 112 V144 M138 112 V144" />
      </g>

      {/* Rivière et reflets */}
      <rect x="0" y="192" width="200" height="46" fill={`url(#${water})`} />
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.9" opacity="0.55">
        <path d="M0 199 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
        <path d="M0 208 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
        <path d="M0 221 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
        <path d="M0 234 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
      </g>
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.7" opacity="0.35">
        <path d="M14 203 q7 -3 14 0 t14 0 t14 0" />
        <path d="M112 202 q7 -3 14 0 t14 0 t14 0 t14 0" />
        <path d="M28 216 q7 -3 14 0 t14 0 t14 0 t14 0" />
      </g>
      {/* Reflets des arches sur l'eau */}
      <g fill="none" stroke="var(--color-brass)" strokeWidth="0.9" opacity="0.32">
        <path d="M24 196 V212 M74 197 V218 M100 196 V222 M126 198 V218 M176 197 V210" />
      </g>
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.8" opacity="0.3">
        <path d="M34 200 H44 M88 204 H102 M112 210 H124 M60 208 H70" />
      </g>

      {/* Cyprès et berges au premier plan */}
      <path
        d="M14 222 C 8 198 10 162 16 132 C 22 160 24 196 20 222 Z"
        fill="var(--color-foil-deep)"
        stroke="var(--color-verdigris)"
        strokeWidth="0.6"
      />
      <path
        d="M24 222 C 20 204 21 178 25 158 C 29 178 30 202 28 222 Z"
        fill="var(--color-verdigris)"
        opacity="0.6"
      />
      <path
        d="M184 222 C 178 198 180 164 186 138 C 192 164 194 198 190 222 Z"
        fill="var(--color-foil-deep)"
        stroke="var(--color-verdigris)"
        strokeWidth="0.6"
      />
      <path
        d="M174 222 C 170 206 171 184 175 166 C 179 184 180 206 178 222 Z"
        fill="var(--color-verdigris)"
        opacity="0.6"
      />
      <path
        d="M0 228 C 26 220 44 224 60 234 H0 Z M200 228 C 174 220 156 224 140 234 H200 Z"
        fill="var(--color-foil-deep)"
        opacity="0.85"
      />

      {/* Voile sombre sur la zone basse */}
      <rect x="0" y="220" width="200" height="60" fill={`url(#${fade})`} />

      {/* Ornement : arcatures antiques, branches de laurier */}
      <g fill="none" stroke="var(--color-brass)" opacity="0.55">
        <path
          strokeWidth="1"
          d="M16 24 V17 A12 10 0 0 1 40 17 V24 M40 24 V17 A12 10 0 0 1 64 17 V24 M64 24 V17 A12 10 0 0 1 88 17 V24 M88 24 V17 A12 10 0 0 1 112 17 V24 M112 24 V17 A12 10 0 0 1 136 17 V24 M136 24 V17 A12 10 0 0 1 160 17 V24 M160 24 V17 A12 10 0 0 1 184 17 V24"
        />
        <path d="M12 28 H188" strokeWidth="0.7" opacity="0.65" />
      </g>
      <g fill="var(--color-verdigris)" opacity="0.6">
        <path d="M16 42 C 26 32 40 28 56 30 C 44 34 30 40 20 46 Z" />
        <path d="M26 40 q4 -6 10 -6 q-4 6 -10 6 Z" />
        <path d="M36 36 q5 -5 10 -4 q-4 5 -10 4 Z" />
        <path d="M46 32 q5 -4 10 -3 q-4 4 -10 3 Z" />
      </g>
      <g transform="translate(200 0) scale(-1 1)" fill="var(--color-verdigris)" opacity="0.6">
        <path d="M16 42 C 26 32 40 28 56 30 C 44 34 30 40 20 46 Z" />
        <path d="M26 40 q4 -6 10 -6 q-4 6 -10 6 Z" />
        <path d="M36 36 q5 -5 10 -4 q-4 5 -10 4 Z" />
        <path d="M46 32 q5 -4 10 -3 q-4 4 -10 3 Z" />
      </g>
      <path
        d="M7 34 V250 M193 34 V250"
        stroke="var(--color-brass)"
        strokeWidth="0.7"
        opacity="0.25"
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 17 — Cité de Carcassonne : double enceinte, tours à toits coniques         */
/* -------------------------------------------------------------------------- */

export function CiteCarcassonneArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const moon = `${uid}-moon`;
  const stone = `${uid}-stone`;
  const roof = `${uid}-roof`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-indigo)" />
          <stop offset="0.5" stopColor="var(--color-foil-deep)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <radialGradient id={moon} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-brass-pale)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--color-indigo)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={stone} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-vellum)" />
          <stop offset="0.55" stopColor="var(--color-vellum-edge)" />
          <stop offset="1" stopColor="var(--color-brass-deep)" />
        </linearGradient>
        <linearGradient id={roof} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-oxide)" />
          <stop offset="1" stopColor="var(--color-brass-deep)" />
        </linearGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-cabinet-sunk)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Ciel nocturne et croissant de lune */}
      <rect width="200" height="280" fill={`url(#${sky})`} />
      <g fill="var(--color-vellum)" opacity="0.75">
        <circle cx="62" cy="22" r="0.8" />
        <circle cx="84" cy="40" r="1" />
        <circle cx="120" cy="30" r="0.7" />
        <circle cx="144" cy="46" r="0.9" />
        <circle cx="176" cy="24" r="0.8" />
        <circle cx="186" cy="70" r="0.7" />
        <circle cx="60" cy="62" r="0.7" />
        <circle cx="152" cy="72" r="0.6" />
        <circle cx="22" cy="84" r="0.7" />
        <circle cx="168" cy="104" r="0.6" />
      </g>
      <circle cx="34" cy="38" r="22" fill={`url(#${moon})`} />
      <circle cx="34" cy="38" r="11" fill="var(--color-brass-pale)" opacity="0.95" />
      <circle cx="39" cy="34" r="9" fill="var(--color-indigo)" opacity="0.95" />

      {/* Collines */}
      <path
        d="M0 182 C 40 168 80 162 120 166 C 150 168 180 176 200 182 V204 H0 Z"
        fill="var(--color-indigo)"
        opacity="0.55"
      />
      <path
        d="M0 196 C 28 184 54 176 78 170 C 102 164 128 162 152 166 C 174 170 190 180 200 188 V240 H0 Z"
        fill="var(--color-foil-deep)"
        stroke="var(--color-verdigris)"
        strokeWidth="0.6"
        opacity="0.9"
      />

      {/* Enceinte intérieure : courtine et tours à toits coniques */}
      <rect
        x="32"
        y="150"
        width="152"
        height="32"
        fill={`url(#${stone})`}
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M42 150 V145 H46 V150 Z M62 150 V145 H66 V150 Z M67 150 V145 H71 V150 Z M118 150 V145 H122 V150 Z M138 150 V145 H142 V150 Z M143 150 V145 H147 V150 Z M160 150 V145 H164 V150 Z"
        fill="var(--color-brass)"
      />

      <g stroke="var(--color-brass-deep)" strokeWidth="0.8">
        {/* Tour 1 */}
        <rect x="24" y="126" width="18" height="54" fill={`url(#${stone})`} />
        <path d="M20 126 L33 100 L46 126 Z" fill={`url(#${roof})`} />
        <path
          d="M33 101 V126 M26 126 L33 106 M40 126 L33 106"
          fill="none"
          strokeWidth="0.5"
          opacity="0.5"
        />
        {/* Tour 2 */}
        <rect x="48" y="140" width="14" height="40" fill={`url(#${stone})`} />
        <path d="M44 140 L55 118 L66 140 Z" fill={`url(#${roof})`} />
        <path d="M55 119 V140" fill="none" strokeWidth="0.5" opacity="0.5" />
        {/* Tour 3 */}
        <rect x="72" y="132" width="12" height="48" fill={`url(#${stone})`} />
        <path d="M68 132 L78 110 L88 132 Z" fill={`url(#${roof})`} />
        {/* Donjon central */}
        <rect x="88" y="116" width="30" height="64" fill={`url(#${stone})`} />
        <path d="M84 116 L103 82 L122 116 Z" fill={`url(#${roof})`} />
        <path
          d="M103 83 V116 M93 116 L103 90 M113 116 L103 90"
          fill="none"
          strokeWidth="0.5"
          opacity="0.5"
        />
        {/* Tourelle d'escalier */}
        <rect x="104" y="128" width="12" height="52" fill={`url(#${stone})`} />
        <path d="M101 128 L110 104 L119 128 Z" fill={`url(#${roof})`} />
        {/* Tour 5 */}
        <rect x="124" y="138" width="14" height="42" fill={`url(#${stone})`} />
        <path d="M120 138 L131 116 L142 138 Z" fill={`url(#${roof})`} />
        {/* Tour 6 */}
        <rect x="146" y="134" width="14" height="46" fill={`url(#${stone})`} />
        <path d="M142 134 L153 112 L164 134 Z" fill={`url(#${roof})`} />
        {/* Tour 7 */}
        <rect x="166" y="124" width="16" height="56" fill={`url(#${stone})`} />
        <path d="M162 124 L174 100 L186 124 Z" fill={`url(#${roof})`} />
        <path
          d="M174 101 V124 M168 124 L174 106 M180 124 L174 106"
          fill="none"
          strokeWidth="0.5"
          opacity="0.5"
        />
      </g>
      {/* Épi de faîtage et drapeaux */}
      <path
        d="M103 82 V70 M174 100 V90 M33 100 V92 M55 118 V110"
        stroke="var(--color-brass)"
        strokeWidth="1"
      />
      <path
        d="M103 70 L116 73 L103 77 Z"
        fill="var(--color-oxide)"
        stroke="var(--color-brass)"
        strokeWidth="0.5"
      />
      <path
        d="M174 90 L184 93 L174 96 Z"
        fill="var(--color-brass)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <path d="M33 92 L42 94 L33 97 Z" fill="var(--color-oxide)" opacity="0.85" />
      <path d="M55 110 L62 112 L55 115 Z" fill="var(--color-oxide)" opacity="0.8" />

      {/* Fenêtres chaudes et détails de pierre */}
      <g fill="var(--color-medal-or)">
        <rect x="30" y="138" width="4" height="8" rx="2" opacity="0.9" />
        <rect x="30" y="158" width="4" height="7" rx="2" opacity="0.75" />
        <rect x="53" y="148" width="4" height="7" rx="2" opacity="0.85" />
        <rect x="76" y="142" width="4" height="7" rx="2" opacity="0.8" />
        <rect x="95" y="128" width="4" height="9" rx="2" opacity="0.92" />
        <rect x="108" y="144" width="4" height="8" rx="2" opacity="0.8" />
        <rect x="95" y="158" width="4" height="8" rx="2" opacity="0.7" />
        <rect x="129" y="148" width="4" height="7" rx="2" opacity="0.85" />
        <rect x="151" y="144" width="4" height="7" rx="2" opacity="0.85" />
        <rect x="171" y="136" width="4" height="8" rx="2" opacity="0.9" />
        <rect x="171" y="158" width="4" height="7" rx="2" opacity="0.7" />
      </g>
      <g fill="var(--color-cabinet-sunk)" opacity="0.6">
        <rect x="38" y="148" width="3" height="6" rx="1.5" />
        <rect x="113" y="136" width="3" height="6" rx="1.5" />
        <rect x="155" y="154" width="3" height="6" rx="1.5" />
      </g>
      <g fill="none" stroke="var(--color-brass-deep)" strokeWidth="0.5" opacity="0.35">
        <path d="M24 134 H42 M24 152 H42 M48 148 H62 M48 166 H62 M88 126 H118 M88 144 H118 M88 162 H118 M124 144 H138 M146 140 H160 M166 132 H182 M166 152 H182" />
      </g>

      {/* Enceinte extérieure et tours d'angle */}
      <rect
        x="8"
        y="174"
        width="184"
        height="24"
        fill={`url(#${stone})`}
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        opacity="0.96"
      />
      <path
        d="M14 174 V168 H19 V174 Z M23 174 V168 H28 V174 Z M32 174 V168 H37 V174 Z M41 174 V168 H46 V174 Z M50 174 V168 H55 V174 Z M59 174 V168 H64 V174 Z M68 174 V168 H73 V174 Z M77 174 V168 H82 V174 Z M86 174 V168 H91 V174 Z M95 174 V168 H100 V174 Z M104 174 V168 H109 V174 Z M113 174 V168 H118 V174 Z M122 174 V168 H127 V174 Z M131 174 V168 H136 V174 Z M140 174 V168 H145 V174 Z M149 174 V168 H154 V174 Z M158 174 V168 H163 V174 Z M167 174 V168 H172 V174 Z M176 174 V168 H181 V174 Z M185 174 V168 H190 V174 Z"
        fill="var(--color-brass)"
      />
      <path d="M8 190 H192" stroke="var(--color-brass-deep)" strokeWidth="0.6" opacity="0.5" />
      {/* Tours de l'enceinte extérieure */}
      <g stroke="var(--color-brass-deep)" strokeWidth="0.8">
        <rect x="8" y="158" width="16" height="40" fill={`url(#${stone})`} />
        <path d="M4 158 L16 134 L28 158 Z" fill={`url(#${roof})`} />
        <rect x="58" y="166" width="14" height="32" fill={`url(#${stone})`} />
        <path d="M54 166 L65 146 L76 166 Z" fill={`url(#${roof})`} />
        <rect x="128" y="166" width="14" height="32" fill={`url(#${stone})`} />
        <path d="M124 166 L135 146 L146 166 Z" fill={`url(#${roof})`} />
        <rect x="176" y="158" width="16" height="40" fill={`url(#${stone})`} />
        <path d="M172 158 L184 134 L196 158 Z" fill={`url(#${roof})`} />
      </g>
      {/* Porte et fenêtres de l'enceinte extérieure */}
      <path
        d="M93 198 V184 Q100 176 107 184 V198 Z"
        fill="var(--color-cabinet-sunk)"
        stroke="var(--color-brass)"
        strokeWidth="0.9"
      />
      <path
        d="M96 198 V186 M100 198 V182 M104 198 V186 M94 190 H106"
        stroke="var(--color-brass)"
        strokeWidth="0.5"
        opacity="0.5"
      />
      <g fill="var(--color-medal-or)">
        <rect x="14" y="170" width="3" height="6" rx="1.5" opacity="0.85" />
        <rect x="63" y="176" width="3" height="6" rx="1.5" opacity="0.85" />
        <rect x="133" y="176" width="3" height="6" rx="1.5" opacity="0.85" />
        <rect x="182" y="170" width="3" height="6" rx="1.5" opacity="0.85" />
      </g>

      {/* Faubourg sombre, route et arbres */}
      <path d="M0 198 H200 V240 H0 Z" fill="var(--color-foil-deep)" opacity="0.4" />
      <path
        d="M92 198 C 84 214 64 230 40 246 L 64 250 C 84 234 98 216 108 198 Z"
        fill="var(--color-brass-deep)"
        opacity="0.42"
      />
      <path
        d="M0 220 C 10 204 18 194 24 178 C 27 196 30 208 34 220 Z"
        fill="var(--color-foil-deep)"
        stroke="var(--color-verdigris)"
        strokeWidth="0.5"
      />
      <path
        d="M200 220 C 190 204 182 194 176 178 C 173 196 170 208 166 220 Z"
        fill="var(--color-foil-deep)"
        stroke="var(--color-verdigris)"
        strokeWidth="0.5"
      />
      <rect x="0" y="206" width="200" height="74" fill={`url(#${fade})`} />

      {/* Ornement : croix occitane discrète, créneaux de coin, filet */}
      <g opacity="0.7">
        <circle cx="100" cy="26" r="3" fill="var(--color-brass)" />
        <path
          d="M100 22 V12 M100 30 V40 M95 26 H86 M105 26 H114"
          stroke="var(--color-brass)"
          strokeWidth="1.6"
        />
        <g fill="var(--color-brass)">
          <circle cx="100" cy="11" r="2" />
          <circle cx="100" cy="41" r="2" />
          <circle cx="85" cy="26" r="2" />
          <circle cx="115" cy="26" r="2" />
        </g>
        <g fill="var(--color-brass-pale)" opacity="0.8">
          <circle cx="95.3" cy="21.3" r="1.1" />
          <circle cx="104.7" cy="21.3" r="1.1" />
          <circle cx="95.3" cy="30.7" r="1.1" />
          <circle cx="104.7" cy="30.7" r="1.1" />
        </g>
      </g>
      <g fill="var(--color-brass)" opacity="0.4">
        <path d="M12 20 V12 H18 V18 H23 V12 H29 V18 H34 V12 H40 V20 Z" />
        <path d="M160 20 V12 H166 V18 H171 V12 H177 V18 H182 V12 H188 V20 Z" />
      </g>
      <rect
        x="6"
        y="6"
        width="188"
        height="268"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.7"
        opacity="0.25"
      />
      <path
        d="M14 50 H30 M170 50 H186"
        stroke="var(--color-brass)"
        strokeWidth="0.8"
        opacity="0.35"
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 18 — Château des ducs de Bretagne (Nantes) : forteresse, douves, pont-levis */
/* -------------------------------------------------------------------------- */

export function ChateauDucsBretagneArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const glow = `${uid}-glow`;
  const stone = `${uid}-stone`;
  const roof = `${uid}-roof`;
  const moat = `${uid}-moat`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-indigo)" />
          <stop offset="0.5" stopColor="var(--color-foil-deep)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <radialGradient id={glow} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-verdigris)" stopOpacity="0.4" />
          <stop offset="1" stopColor="var(--color-indigo)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={stone} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-vellum)" />
          <stop offset="0.4" stopColor="var(--color-metal-argent)" />
          <stop offset="0.75" stopColor="var(--color-brass)" />
          <stop offset="1" stopColor="var(--color-brass-deep)" />
        </linearGradient>
        <linearGradient id={roof} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-oxide)" />
          <stop offset="0.55" stopColor="var(--color-foil-deep)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <linearGradient id={moat} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-verdigris)" />
          <stop offset="0.35" stopColor="var(--color-indigo)" />
          <stop offset="0.8" stopColor="var(--color-foil-deep)" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" />
        </linearGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-cabinet-sunk)" stopOpacity="0" />
          <stop offset="1" stopColor="var(--color-cabinet-sunk)" stopOpacity="0.95" />
        </linearGradient>
      </defs>

      {/* Ciel nocturne */}
      <rect width="200" height="280" fill={`url(#${sky})`} />
      <g fill="var(--color-vellum)" opacity="0.75">
        <circle cx="16" cy="30" r="0.9" />
        <circle cx="44" cy="20" r="0.8" />
        <circle cx="66" cy="42" r="1" />
        <circle cx="92" cy="22" r="0.8" />
        <circle cx="116" cy="46" r="0.7" />
        <circle cx="138" cy="24" r="0.9" />
        <circle cx="186" cy="34" r="0.9" />
        <circle cx="176" cy="66" r="0.8" />
        <circle cx="28" cy="64" r="0.7" />
        <circle cx="70" cy="74" r="0.6" />
        <circle cx="124" cy="72" r="0.6" />
      </g>
      <circle cx="156" cy="42" r="26" fill="var(--color-brass)" opacity="0.12" />
      <circle cx="156" cy="42" r="12" fill="var(--color-brass-pale)" opacity="0.92" />
      <circle cx="152" cy="38" r="2.6" fill="var(--color-brass)" opacity="0.35" />
      <circle cx="160" cy="46" r="1.8" fill="var(--color-brass)" opacity="0.3" />
      <circle cx="100" cy="184" r="86" fill={`url(#${glow})`} />

      {/* Courtines et tours : forteresse des ducs */}
      <g stroke="var(--color-brass-deep)" strokeWidth="0.9">
        {/* Tour gauche */}
        <path
          d="M22 194 V126 C 22 118 32 114 40 114 C 48 114 58 118 58 126 V194 Z"
          fill={`url(#${stone})`}
        />
        <path d="M18 124 L40 82 L62 124 Q40 118 18 124 Z" fill={`url(#${roof})`} />
        {/* Tour droite */}
        <path
          d="M142 194 V128 C 142 120 152 116 160 116 C 168 116 178 120 178 128 V194 Z"
          fill={`url(#${stone})`}
        />
        <path d="M138 126 L160 84 L182 126 Q160 120 138 126 Z" fill={`url(#${roof})`} />
        {/* Courtines */}
        <rect x="57" y="150" width="78" height="44" fill={`url(#${stone})`} />
        {/* Tourelles du châtelet d'entrée */}
        <rect x="78" y="134" width="16" height="60" fill={`url(#${stone})`} />
        <path d="M74 134 L86 106 L98 134 Z" fill={`url(#${roof})`} />
        <rect x="106" y="134" width="16" height="60" fill={`url(#${stone})`} />
        <path d="M102 134 L114 106 L126 134 Z" fill={`url(#${roof})`} />
        <rect x="94" y="144" width="12" height="50" fill={`url(#${stone})`} />
      </g>
      {/* Créneaux et machicoulis des courtines */}
      <path
        d="M60 150 V144 H65 V150 Z M69 150 V144 H74 V150 Z M122 150 V144 H127 V150 Z M131 150 V144 H136 V150 Z"
        fill="var(--color-brass)"
      />
      <path
        d="M59 156 H76 M120 156 H138 M78 140 H94 M106 140 H122"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.45"
      />
      {/* Fûts, ardoises et ombres des tours */}
      <path
        d="M40 83 V122 M30 122 L40 96 M50 122 L40 96 M160 85 V124 M150 124 L160 98 M170 124 L160 98 M86 107 V132 M80 132 L86 112 M92 132 L86 112 M114 107 V132 M108 132 L114 112 M120 132 L114 112"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.45"
      />
      <path
        d="M46 116 C 54 118 58 122 58 128 V194 H46 Z M166 118 C 174 120 178 124 178 130 V194 H166 Z"
        fill="var(--color-cabinet-sunk)"
        opacity="0.18"
      />
      <path
        d="M26 124 Q40 119 54 124 M146 126 Q160 121 174 126"
        fill="none"
        stroke="var(--color-brass)"
        strokeWidth="0.8"
        opacity="0.7"
      />
      {/* Épis et bannières */}
      <path
        d="M40 82 V72 M160 84 V74 M86 106 V98 M114 106 V98"
        stroke="var(--color-brass)"
        strokeWidth="1"
      />
      <path
        d="M40 72 L51 75 L40 79 Z"
        fill="var(--color-oxide)"
        stroke="var(--color-brass)"
        strokeWidth="0.4"
      />
      <path
        d="M160 74 L149 77 L160 81 Z"
        fill="var(--color-brass)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />

      {/* Fenêtres chaudes */}
      <g fill="var(--color-medal-or)">
        <rect x="35" y="140" width="5" height="9" rx="2.5" opacity="0.92" />
        <rect x="35" y="162" width="5" height="8" rx="2.5" opacity="0.8" />
        <rect x="47" y="150" width="4" height="8" rx="2" opacity="0.7" />
        <rect x="155" y="142" width="5" height="9" rx="2.5" opacity="0.92" />
        <rect x="155" y="164" width="5" height="8" rx="2.5" opacity="0.8" />
        <rect x="147" y="152" width="4" height="8" rx="2" opacity="0.7" />
        <rect x="83" y="146" width="4" height="8" rx="2" opacity="0.9" />
        <rect x="83" y="168" width="4" height="8" rx="2" opacity="0.8" />
        <rect x="111" y="146" width="4" height="8" rx="2" opacity="0.9" />
        <rect x="111" y="168" width="4" height="8" rx="2" opacity="0.8" />
        <rect x="65" y="162" width="3.5" height="7" rx="1.7" opacity="0.8" />
        <rect x="130" y="160" width="3.5" height="7" rx="1.7" opacity="0.8" />
        <rect x="97" y="152" width="6" height="8" rx="3" opacity="0.75" />
      </g>
      <g fill="none" stroke="var(--color-brass-deep)" strokeWidth="0.5" opacity="0.35">
        <path d="M22 138 H58 M22 158 H58 M22 176 H58 M142 140 H178 M142 160 H178 M142 178 H178 M57 166 H78 M57 180 H78 M122 166 H142 M122 180 H142" />
      </g>

      {/* Porte, herse et pont-levis */}
      <path
        d="M96 194 V172 Q100 164 104 172 V194 Z"
        fill="var(--color-cabinet-sunk)"
        stroke="var(--color-brass)"
        strokeWidth="0.9"
      />
      <path d="M96 194 V172 Q100 164 104 172 V194 Z" fill="var(--color-medal-or)" opacity="0.16" />
      <path
        d="M98 194 V176 M102 194 V176 M97 180 H103 M97 187 H103"
        stroke="var(--color-brass)"
        strokeWidth="0.5"
        opacity="0.55"
      />

      {/* Douves : eau et reflets */}
      <rect x="0" y="194" width="200" height="44" fill={`url(#${moat})`} />
      <path d="M0 194 H200" stroke="var(--color-verdigris)" strokeWidth="1" opacity="0.7" />
      {/* Reflets sombres des tours */}
      <g fill="var(--color-cabinet-sunk)" opacity="0.32">
        <path d="M24 196 H56 V212 C 46 220 32 220 24 212 Z" />
        <path d="M144 196 H176 V212 C 166 220 152 220 144 212 Z" />
        <path d="M80 196 H92 V208 C 88 214 84 214 80 208 Z" />
        <path d="M108 196 H120 V208 C 116 214 112 214 108 208 Z" />
      </g>
      {/* Reflets chauds des fenêtres */}
      <g stroke="var(--color-medal-or)" strokeLinecap="round" opacity="0.4">
        <path
          d="M36 200 H42 M36 205 H42 M156 200 H162 M156 205 H162 M84 200 H88 M112 200 H116 M97 198 H103"
          strokeWidth="1"
        />
      </g>
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.9" opacity="0.55">
        <path d="M0 203 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
        <path d="M0 213 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
        <path d="M0 226 q10 -3 20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0 t20 0" />
      </g>
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.7" opacity="0.32">
        <path d="M14 208 q8 -3 16 0 t16 0 t16 0" />
        <path d="M136 207 q8 -3 16 0 t16 0 t16 0" />
        <path d="M58 219 q8 -3 16 0 t16 0 t16 0" />
      </g>

      {/* Pont-levis et chaînes */}
      <path
        d="M86 196 H114 L119 213 H81 Z"
        fill="var(--color-brass-deep)"
        stroke="var(--color-brass)"
        strokeWidth="0.9"
      />
      <path
        d="M84 201 H116 M83 206 H117 M82 211 H118"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.5"
        opacity="0.45"
      />
      <path
        d="M92 172 L84 198 M108 172 L116 198"
        fill="none"
        stroke="var(--color-brass-pale)"
        strokeWidth="0.8"
        strokeDasharray="2 2"
        opacity="0.7"
      />

      {/* Voile sombre sur la zone basse */}
      <rect x="0" y="230" width="200" height="50" fill={`url(#${fade})`} />

      {/* Ornement : mouchetures d'hermine et vagues des douves */}
      <g fill="none" stroke="var(--color-brass)" strokeWidth="0.7" opacity="0.35">
        <path d="M10 12 H190" />
        <path d="M10 42 H190" />
      </g>
      <g fill="var(--color-vellum)" opacity="0.6">
        <g transform="translate(23 27)">
          <path d="M0 -7 C 2 -3 2.4 -1 0 1 C -2.4 -1 -2 -3 0 -7 Z" />
          <circle cx="-3.2" cy="0" r="1.1" />
          <circle cx="0" cy="-2.4" r="1.1" />
          <circle cx="3.2" cy="0" r="1.1" />
        </g>
        <g transform="translate(49 27)">
          <path d="M0 -7 C 2 -3 2.4 -1 0 1 C -2.4 -1 -2 -3 0 -7 Z" />
          <circle cx="-3.2" cy="0" r="1.1" />
          <circle cx="0" cy="-2.4" r="1.1" />
          <circle cx="3.2" cy="0" r="1.1" />
        </g>
        <g transform="translate(75 27)">
          <path d="M0 -7 C 2 -3 2.4 -1 0 1 C -2.4 -1 -2 -3 0 -7 Z" />
          <circle cx="-3.2" cy="0" r="1.1" />
          <circle cx="0" cy="-2.4" r="1.1" />
          <circle cx="3.2" cy="0" r="1.1" />
        </g>
        <g transform="translate(101 27)">
          <path d="M0 -7 C 2 -3 2.4 -1 0 1 C -2.4 -1 -2 -3 0 -7 Z" />
          <circle cx="-3.2" cy="0" r="1.1" />
          <circle cx="0" cy="-2.4" r="1.1" />
          <circle cx="3.2" cy="0" r="1.1" />
        </g>
        <g transform="translate(127 27)">
          <path d="M0 -7 C 2 -3 2.4 -1 0 1 C -2.4 -1 -2 -3 0 -7 Z" />
          <circle cx="-3.2" cy="0" r="1.1" />
          <circle cx="0" cy="-2.4" r="1.1" />
          <circle cx="3.2" cy="0" r="1.1" />
        </g>
        <g transform="translate(153 27)">
          <path d="M0 -7 C 2 -3 2.4 -1 0 1 C -2.4 -1 -2 -3 0 -7 Z" />
          <circle cx="-3.2" cy="0" r="1.1" />
          <circle cx="0" cy="-2.4" r="1.1" />
          <circle cx="3.2" cy="0" r="1.1" />
        </g>
        <g transform="translate(179 27)">
          <path d="M0 -7 C 2 -3 2.4 -1 0 1 C -2.4 -1 -2 -3 0 -7 Z" />
          <circle cx="-3.2" cy="0" r="1.1" />
          <circle cx="0" cy="-2.4" r="1.1" />
          <circle cx="3.2" cy="0" r="1.1" />
        </g>
      </g>
      <g fill="none" stroke="var(--color-verdigris)" strokeWidth="0.8" opacity="0.35">
        <path d="M8 248 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" />
        <path d="M0 260 q8 -6 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" />
        <path d="M12 244 C 4 246 2 236 10 234 C 16 232 18 240 12 242" />
        <path d="M188 244 C 196 246 198 236 190 234 C 184 232 182 240 188 242" />
      </g>
    </>
  );
}
