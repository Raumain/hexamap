import { useId } from 'react';

/**
 * « Les planches du Patrimoine — version jour », lot 1.
 * Même contrat que `types.ts` : repère 200×280, aucun texte, jetons
 * uniquement, zone basse claire et calme sous le voile vélin de la carte.
 */

/* -------------------------------------------------------------------------- */
/* 1. Tour Eiffel — jour                                                      */
/* -------------------------------------------------------------------------- */

export function TourEiffelDayArt() {
  const uid = useId().replace(/:/g, '');
  const skyId = `${uid}-sky`;
  const glowId = `${uid}-glow`;
  const seineId = `${uid}-seine`;
  return (
    <>
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.42" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.68" stopColor="var(--color-jour-horizon)" />
          <stop offset="0.84" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <radialGradient id={glowId} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={seineId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-eau)" />
          <stop offset="0.4" stopColor="var(--color-jour-eau)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
      </defs>

      {/* Ciel clair et soleil de Paris */}
      <rect width="200" height="280" fill={`url(#${skyId})`} />
      <circle cx="158" cy="48" r="38" fill={`url(#${glowId})`} />
      <circle cx="158" cy="48" r="12" fill="var(--color-jour-soleil-pale)" />
      <circle cx="158" cy="48" r="8.5" fill="var(--color-jour-soleil)" />

      {/* Nuages légers */}
      <g fill="var(--color-vellum)" opacity="0.62">
        <path d="M14 34 C 26 28 42 29 54 33 C 46 37 28 38 14 34 Z" />
        <path d="M110 62 C 122 57 136 58 148 61 C 138 65 122 66 110 62 Z" />
        <path d="M74 22 C 82 18 92 19 100 22 C 93 25 82 25 74 22 Z" />
      </g>

      {/* Toits de Paris, pierres claires et ardoise douce */}
      <path
        d="M0 204 V192 L11 192 V182 L21 182 L27 173 L33 182 V194 H47 V188 L59 188 L63 181 L67 188 V196 H133 V190 L145 190 L149 181 L153 190 V198 H169 V188 L185 188 L192 196 H200 V222 H0 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.7"
      />
      <g fill="var(--color-jour-eau-profonde)" opacity="0.7">
        <rect x="13" y="196" width="2" height="3" />
        <rect x="24" y="186" width="2" height="3" />
        <rect x="38" y="199" width="2" height="3" />
        <rect x="54" y="200" width="2" height="3" />
        <rect x="139" y="199" width="2" height="3" />
        <rect x="158" y="201" width="2" height="3" />
        <rect x="176" y="197" width="2" height="3" />
      </g>

      {/* Tour Eiffel — silhouette ajourée à quatre pieds, fer laiton et brun */}
      <path
        d="M54 198 C 70 160 80 132 88 112 L 92 94 L 94 74 C 95 60 97 46 100 34 C 103 46 105 60 106 74 L 108 94 L 112 112 C 120 132 130 160 146 198 H 128 C 120 168 112 146 106 130 H 94 C 88 146 80 168 72 198 Z"
        fill="var(--color-jour-terre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="1.2"
      />
      {/* Facette ensoleillée du fût */}
      <path
        d="M100 34 C 97 46 95 60 94 74 L 92 94 L 88 112 C 80 132 70 160 54 198 H 72 C 80 168 88 146 94 130 H 100 Z"
        fill="var(--color-brass)"
        opacity="0.35"
      />
      {/* Treillis du fût */}
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.55" opacity="0.8">
        <path d="M95 82 H105 M94 92 H106 M90 102 H110 M88 114 H112 M85 124 H115" />
        <path d="M95 82 L106 92 L90 102 L112 114 L85 124" />
        <path d="M105 82 L94 92 L110 102 L88 114 L115 124" />
      </g>
      {/* Treillis des pieds */}
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.55" opacity="0.72">
        <path d="M82 136 L86 156 M91 136 L74 156 M74 156 L79 176 M86 156 L65 176 M65 176 L72 196 M79 176 L57 196" />
        <path d="M118 136 L114 156 M109 136 L126 156 M126 156 L121 176 M114 156 L135 176 M135 176 L128 196 M121 176 L143 196" />
      </g>
      {/* Plateformes */}
      <rect x="84" y="124" width="32" height="4" fill="var(--color-brass-deep)" />
      <rect
        x="72"
        y="150"
        width="56"
        height="5"
        fill="var(--color-brass-deep)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.7"
      />
      <g stroke="var(--color-brass)" strokeWidth="0.6" opacity="0.9">
        <path d="M85 119 V124 M91 119 V124 M97 119 V124 M103 119 V124 M109 119 V124 M115 119 V124" />
      </g>
      {/* Flèche et antenne */}
      <path d="M100 34 V18" stroke="var(--color-brass-deep)" strokeWidth="1.2" />
      <circle cx="100" cy="17" r="6" fill="var(--color-jour-soleil)" opacity="0.35" />
      <circle cx="100" cy="17" r="2.4" fill="var(--color-brass-deep)" />

      {/* La Seine, lumière du jour */}
      <rect x="0" y="214" width="200" height="66" fill={`url(#${seineId})`} />
      <path
        d="M0 214 H200"
        stroke="var(--color-jour-eau-profonde)"
        strokeWidth="0.8"
        opacity="0.55"
      />
      <g fill="none" strokeLinecap="round">
        <path
          d="M0 221 C 30 218 52 224 82 221 S 142 218 200 223"
          stroke="var(--color-jour-eau-profonde)"
          strokeWidth="0.8"
          opacity="0.5"
        />
        <path
          d="M0 233 C 40 229 72 237 112 232 S 172 229 200 235"
          stroke="var(--color-jour-soleil)"
          strokeWidth="0.8"
          opacity="0.55"
        />
        <path
          d="M0 250 C 36 246 68 254 102 249 S 166 246 200 252"
          stroke="var(--color-jour-eau-profonde)"
          strokeWidth="0.8"
          opacity="0.32"
        />
        <path
          d="M0 266 C 40 262 76 270 114 265 S 174 262 200 268"
          stroke="var(--color-vellum-edge)"
          strokeWidth="0.8"
          opacity="0.65"
        />
      </g>
      {/* Reflets dorés du soleil */}
      <g fill="none" stroke="var(--color-jour-soleil-pale)" strokeLinecap="round">
        <path d="M90 221 H110" strokeWidth="1.3" opacity="0.8" />
        <path d="M93 228 H107" strokeWidth="1.1" opacity="0.7" />
        <path d="M86 236 H114" strokeWidth="1.2" opacity="0.55" />
        <path d="M94 244 H106" strokeWidth="1" opacity="0.45" />
        <path d="M82 253 H118" strokeWidth="1.1" opacity="0.4" />
      </g>

      {/* Ornement : filet à rivets et arcs des pieds */}
      <g fill="none" stroke="var(--color-brass-deep)">
        <rect x="7" y="7" width="186" height="266" strokeWidth="0.6" opacity="0.5" />
        <path
          d="M7 34 V7 H34 M166 7 H193 V34 M7 246 V273 H34 M166 273 H193 V246"
          strokeWidth="1.1"
          opacity="0.85"
        />
      </g>
      <g fill="var(--color-brass-deep)" opacity="0.72">
        <circle cx="13" cy="13" r="1.4" />
        <circle cx="22" cy="13" r="1" />
        <circle cx="13" cy="22" r="1" />
        <circle cx="187" cy="13" r="1.4" />
        <circle cx="178" cy="13" r="1" />
        <circle cx="187" cy="22" r="1" />
        <circle cx="13" cy="267" r="1.4" />
        <circle cx="22" cy="267" r="1" />
        <circle cx="13" cy="258" r="1" />
        <circle cx="187" cy="267" r="1.4" />
        <circle cx="178" cy="267" r="1" />
        <circle cx="187" cy="258" r="1" />
      </g>
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 2. Basilique de Fourvière — jour                                           */
/* -------------------------------------------------------------------------- */

export function BasiliqueFourviereDayArt() {
  const uid = useId().replace(/:/g, '');
  const skyId = `${uid}-sky`;
  const glowId = `${uid}-glow`;
  return (
    <>
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.38" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.62" stopColor="var(--color-jour-horizon)" />
          <stop offset="0.8" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <radialGradient id={glowId} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${skyId})`} />

      {/* Soleil et nuages */}
      <circle cx="44" cy="46" r="34" fill={`url(#${glowId})`} />
      <circle cx="44" cy="46" r="13" fill="var(--color-jour-soleil-pale)" />
      <circle cx="44" cy="46" r="9" fill="var(--color-jour-soleil)" />
      <g fill="var(--color-vellum)" opacity="0.66">
        <path d="M78 34 C 92 28 110 29 124 33 C 112 37 92 38 78 34 Z" />
        <path d="M140 54 C 152 49 168 50 182 54 C 170 58 152 58 140 54 Z" />
        <path d="M18 86 C 28 82 40 83 50 86 C 40 89 28 89 18 86 Z" />
      </g>

      {/* Crêtes lointaines */}
      <path
        d="M0 160 L14 152 L30 158 L48 148 L66 156 L86 150 L110 154 L132 146 L154 154 L174 148 L200 156 V176 H0 Z"
        fill="var(--color-jour-eau)"
        opacity="0.45"
      />
      <path
        d="M0 160 L14 152 L30 158 L48 148 L66 156 L86 150 L110 154 L132 146 L154 154 L174 148 L200 156"
        fill="none"
        stroke="var(--color-jour-eau-profonde)"
        strokeWidth="0.6"
        opacity="0.4"
      />

      {/* Ville de Lyon en contrebas */}
      <g fill="var(--color-jour-pierre-ombre)" stroke="var(--color-jour-terre)" strokeWidth="0.4">
        <path d="M0 204 V190 H8 V180 H16 V190 H24 V174 H32 V186 H42 V194 H50 V204 Z" />
        <path d="M150 204 V194 H158 V180 H166 V190 H174 V176 H184 V188 H192 V178 H200 V204 Z" />
      </g>
      <g fill="var(--color-jour-eau-profonde)" opacity="0.65">
        <rect x="10" y="194" width="1.4" height="1.8" />
        <rect x="20" y="184" width="1.4" height="1.8" />
        <rect x="28" y="178" width="1.4" height="1.8" />
        <rect x="36" y="190" width="1.4" height="1.8" />
        <rect x="44" y="197" width="1.4" height="1.8" />
        <rect x="156" y="184" width="1.4" height="1.8" />
        <rect x="162" y="192" width="1.4" height="1.8" />
        <rect x="178" y="180" width="1.4" height="1.8" />
        <rect x="186" y="192" width="1.4" height="1.8" />
        <rect x="194" y="182" width="1.4" height="1.8" />
      </g>

      {/* Vallée claire, Saône et Rhône */}
      <rect x="0" y="204" width="200" height="76" fill="var(--color-jour-brume)" />
      <path
        d="M14 204 C 34 210 56 220 74 236 C 86 248 92 264 96 280 H 48 C 54 256 46 238 32 224 C 22 214 12 208 0 204 Z"
        fill="var(--color-jour-eau)"
        opacity="0.85"
      />
      <path
        d="M186 204 C 166 210 144 220 126 236 C 114 248 108 264 104 280 H 152 C 146 256 154 238 168 224 C 178 214 188 208 200 204 Z"
        fill="var(--color-jour-eau)"
        opacity="0.85"
      />
      <g fill="none" stroke="var(--color-jour-soleil-pale)" strokeWidth="0.7" opacity="0.7">
        <path d="M40 220 C 52 232 62 246 68 260" />
        <path d="M28 212 C 44 220 60 232 74 248" />
        <path d="M160 220 C 148 232 138 246 132 260" />
        <path d="M172 212 C 156 220 140 232 126 248" />
      </g>

      {/* Colline de Fourvière */}
      <path
        d="M28 204 C 40 186 52 168 66 152 H 134 C 148 168 160 186 172 204 C 152 212 126 215 100 215 C 74 215 48 212 28 204 Z"
        fill="var(--color-jour-feuille)"
        stroke="var(--color-jour-feuille-profonde)"
        strokeWidth="0.7"
      />
      <path
        d="M60 170 C 64 162 68 156 70 152 H 130 C 136 158 140 164 144 170"
        fill="none"
        stroke="var(--color-jour-feuille-profonde)"
        strokeWidth="0.7"
        opacity="0.5"
      />
      <g fill="none" stroke="var(--color-jour-feuille-profonde)" strokeWidth="0.6" opacity="0.45">
        <path d="M40 200 C 54 188 62 174 72 158" />
        <path d="M160 200 C 146 188 138 174 128 158" />
        <path d="M52 188 L62 184 M138 188 L148 184 M60 202 L70 198 M140 202 L130 198" />
      </g>
      {/* Cyprès et bosquets */}
      <g
        fill="var(--color-jour-feuille-profonde)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.4"
        strokeOpacity="0.45"
      >
        <ellipse cx="42" cy="190" rx="5" ry="11" />
        <ellipse cx="54" cy="180" rx="4" ry="9" />
        <ellipse cx="34" cy="200" rx="5" ry="8" />
        <ellipse cx="158" cy="190" rx="5" ry="11" />
        <ellipse cx="146" cy="180" rx="4" ry="9" />
        <ellipse cx="166" cy="200" rx="5" ry="8" />
      </g>

      {/* Halo lumineux de la basilique */}
      <circle cx="100" cy="116" r="48" fill={`url(#${glowId})`} />

      {/* Basilique Notre-Dame de Fourvière, pierre ivoire au soleil */}
      {/* Travée centrale et fronton */}
      <rect
        x="84"
        y="106"
        width="32"
        height="46"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path
        d="M82 106 L100 90 L118 106 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path d="M82 106 H118" stroke="var(--color-brass-deep)" strokeWidth="0.7" />
      {/* Tours jumelles */}
      <g>
        <rect
          x="70"
          y="98"
          width="14"
          height="54"
          fill="var(--color-jour-pierre)"
          stroke="var(--color-jour-ombre)"
          strokeWidth="0.8"
        />
        <rect
          x="116"
          y="98"
          width="14"
          height="54"
          fill="var(--color-jour-pierre)"
          stroke="var(--color-jour-ombre)"
          strokeWidth="0.8"
        />
        <path
          d="M68 98 Q77 84 86 98 Z"
          fill="var(--color-brass)"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.7"
        />
        <path
          d="M114 98 Q123 84 132 98 Z"
          fill="var(--color-brass)"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.7"
        />
        <path d="M77 86 V78 M123 86 V78" stroke="var(--color-brass-deep)" strokeWidth="0.9" />
        <circle cx="77" cy="77" r="1.3" fill="var(--color-jour-soleil)" />
        <circle cx="123" cy="77" r="1.3" fill="var(--color-jour-soleil)" />
      </g>
      {/* Statue du fronton */}
      <path d="M100 90 V80" stroke="var(--color-brass-deep)" strokeWidth="1.1" />
      <circle cx="100" cy="79" r="1.4" fill="var(--color-jour-soleil-pale)" />
      {/* Baies en journée */}
      <g fill="var(--color-jour-eau-profonde)" opacity="0.78">
        <rect x="74" y="106" width="6" height="9" rx="3" />
        <rect x="74" y="121" width="6" height="9" rx="3" />
        <rect x="74" y="136" width="6" height="8" rx="2" />
        <rect x="120" y="106" width="6" height="9" rx="3" />
        <rect x="120" y="121" width="6" height="9" rx="3" />
        <rect x="120" y="136" width="6" height="8" rx="2" />
      </g>
      <circle cx="100" cy="114" r="5.2" fill="var(--color-jour-soleil-pale)" />
      <circle
        cx="100"
        cy="114"
        r="5.2"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <circle cx="100" cy="114" r="2.2" fill="var(--color-brass-deep)" />
      <g fill="var(--color-brass-deep)">
        <path d="M89 148 V138 A3 3 0 0 1 95 138 V148 Z" />
        <path d="M97 148 V136 A3 3 0 0 1 103 136 V148 Z" />
        <path d="M105 148 V138 A3 3 0 0 1 111 138 V148 Z" />
      </g>
      {/* Corniches et balustrade */}
      <g stroke="var(--color-brass-deep)" strokeWidth="0.6" fill="none" opacity="0.8">
        <path d="M84 118 H116 M84 132 H116 M70 114 H84 M116 114 H130" />
        <path d="M66 148 H134" />
      </g>
      <rect x="64" y="148" width="72" height="3.5" fill="var(--color-brass-deep)" />
      <rect x="68" y="151.5" width="64" height="2.5" fill="var(--color-jour-pierre-ombre)" />

      {/* Brume claire de la vallée */}
      <g fill="var(--color-vellum)" opacity="0.55">
        <ellipse cx="60" cy="214" rx="52" ry="7" />
        <ellipse cx="148" cy="222" rx="46" ry="6" />
      </g>

      {/* Ornement : arcature byzantine et étoiles de coin */}
      <g fill="none" stroke="var(--color-brass-deep)" strokeWidth="0.9" opacity="0.58">
        <path d="M12 10 A8 8 0 0 0 28 10 A8 8 0 0 0 44 10 A8 8 0 0 0 60 10 A8 8 0 0 0 76 10 A8 8 0 0 0 92 10 A8 8 0 0 0 108 10 A8 8 0 0 0 124 10 A8 8 0 0 0 140 10 A8 8 0 0 0 156 10 A8 8 0 0 0 172 10 A8 8 0 0 0 188 10" />
      </g>
      <g fill="var(--color-jour-terre)" opacity="0.65">
        <circle cx="12" cy="10" r="1.3" />
        <circle cx="28" cy="10" r="1.3" />
        <circle cx="44" cy="10" r="1.3" />
        <circle cx="60" cy="10" r="1.3" />
        <circle cx="76" cy="10" r="1.3" />
        <circle cx="92" cy="10" r="1.3" />
        <circle cx="108" cy="10" r="1.3" />
        <circle cx="124" cy="10" r="1.3" />
        <circle cx="140" cy="10" r="1.3" />
        <circle cx="156" cy="10" r="1.3" />
        <circle cx="172" cy="10" r="1.3" />
        <circle cx="188" cy="10" r="1.3" />
      </g>
      <g fill="var(--color-brass-deep)" opacity="0.58">
        <path d="M26 24 L28 30 L34 32 L28 34 L26 40 L24 34 L18 32 L24 30 Z" />
        <path d="M174 24 L176 30 L182 32 L176 34 L174 40 L172 34 L166 32 L172 30 Z" />
      </g>
      <g fill="var(--color-jour-terre)" opacity="0.42">
        <path d="M26 244 L28 250 L34 252 L28 254 L26 260 L24 254 L18 252 L24 250 Z" />
        <path d="M174 244 L176 250 L182 252 L176 254 L174 260 L172 254 L166 252 L172 250 Z" />
      </g>
      <rect
        x="7"
        y="7"
        width="186"
        height="266"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.42"
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 3. Citadelle de Besançon — jour                                            */
/* -------------------------------------------------------------------------- */

export function CitadelleBesanconDayArt() {
  const uid = useId().replace(/:/g, '');
  const skyId = `${uid}-sky`;
  const waterId = `${uid}-water`;
  const bankId = `${uid}-bank`;
  const glowId = `${uid}-glow`;
  return (
    <>
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.4" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.64" stopColor="var(--color-jour-horizon)" />
          <stop offset="0.82" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <linearGradient id={waterId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-eau)" />
          <stop offset="1" stopColor="var(--color-jour-eau-profonde)" />
        </linearGradient>
        <linearGradient id={bankId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-feuille)" />
          <stop offset="0.5" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <radialGradient id={glowId} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil)" stopOpacity="0.45" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${skyId})`} />
      <circle cx="100" cy="118" r="62" fill={`url(#${glowId})`} />

      {/* Soleil et nuages */}
      <circle cx="158" cy="40" r="30" fill={`url(#${glowId})`} />
      <circle cx="158" cy="40" r="12" fill="var(--color-jour-soleil-pale)" />
      <circle cx="158" cy="40" r="8.5" fill="var(--color-jour-soleil)" />
      <g fill="var(--color-vellum)" opacity="0.64">
        <path d="M18 38 C 32 32 48 33 62 37 C 50 41 32 42 18 38 Z" />
        <path d="M84 54 C 96 49 110 50 124 54 C 112 58 96 58 84 54 Z" />
        <path d="M120 24 C 130 20 142 21 152 24 C 142 27 130 27 120 24 Z" />
      </g>

      {/* Collines lointaines */}
      <path
        d="M0 164 L16 150 L34 158 L54 144 L74 154 L98 142 L122 152 L144 146 L166 156 L184 148 L200 158 V180 H0 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.55"
      />
      <path
        d="M0 164 L16 150 L34 158 L54 144 L74 154 L98 142 L122 152 L144 146 L166 156 L184 148 L200 158"
        fill="none"
        stroke="var(--color-jour-feuille-profonde)"
        strokeWidth="0.5"
        opacity="0.4"
      />

      {/* Éperon rocheux */}
      <path
        d="M58 198 L64 180 L56 168 L66 154 L62 138 L74 128 L78 112 H 122 L126 128 L138 138 L134 154 L144 168 L136 180 L142 198 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      {/* Facette ensoleillée et strates */}
      <path
        d="M78 112 L86 112 L84 136 L74 150 L78 168 L66 180 L62 198 L58 198 L64 180 L56 168 L66 154 L62 138 L74 128 Z"
        fill="var(--color-jour-pierre)"
        opacity="0.8"
      />
      <g fill="none" stroke="var(--color-jour-ombre)" strokeWidth="0.6" opacity="0.26">
        <path d="M74 132 L84 144 M88 158 L98 170 M68 172 L78 182 M112 138 L122 148 M118 160 L130 170 M108 178 L120 188" />
      </g>

      {/* Fortifications de Vauban, pierre claire */}
      {/* Couronne bastionnée supérieure */}
      <path
        d="M70 142 V132 L78 118 L86 124 L100 112 L114 124 L122 118 L130 132 V142 Z"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      {/* Donjon et tour centrale */}
      <rect
        x="88"
        y="116"
        width="24"
        height="26"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.7"
      />
      <rect
        x="95"
        y="102"
        width="10"
        height="16"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.7"
      />
      <path
        d="M93 102 L100 90 L107 102 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <path d="M100 90 V79" stroke="var(--color-brass-deep)" strokeWidth="0.9" />
      <path d="M100 80 L112 84 L100 88 Z" fill="var(--color-jour-terre)" />
      <g fill="var(--color-jour-eau-profonde)" opacity="0.72">
        <rect x="94" y="122" width="3" height="5" />
        <rect x="103" y="122" width="3" height="5" />
        <rect x="98.5" y="132" width="3" height="6" />
        <rect x="98.5" y="106" width="3" height="5" />
      </g>
      {/* Ouvrages avancés sur les flancs */}
      <path
        d="M60 176 L70 166 H130 L140 176 L136 182 L128 172 H72 L64 182 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.7"
      />
      <path
        d="M50 172 L64 158 L68 168 L58 182 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path
        d="M150 172 L136 158 L132 168 L142 182 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <rect
        x="96"
        y="160"
        width="8"
        height="14"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.6"
      />
      <path d="M95 160 L100 154 L105 160 Z" fill="var(--color-jour-eau-profonde)" />

      {/* Boucle du Doubs, turquoise lumineuse */}
      <path
        d="M0 174 C 18 170 34 174 48 182 C 62 198 82 206 100 206 C 118 206 138 198 152 182 C 166 174 182 170 200 174 L 200 192 C 184 186 170 190 156 200 C 142 214 122 222 100 222 C 78 222 58 214 44 200 C 30 190 16 186 0 192 Z"
        fill={`url(#${waterId})`}
        opacity="0.95"
      />
      <g
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.6"
        opacity="0.62"
        strokeLinecap="round"
      >
        <path d="M14 184 C 26 182 36 186 46 192" />
        <path d="M58 208 C 72 215 88 218 100 218" />
        <path d="M142 208 C 128 215 112 218 100 218" />
        <path d="M154 192 C 164 186 176 182 188 184" />
        <path d="M70 203 C 80 207 92 209 102 209" />
      </g>

      {/* Pont sur le Doubs */}
      <g fill="none" stroke="var(--color-brass-deep)" strokeWidth="0.9">
        <path d="M8 178 H46" />
        <path d="M14 178 A7 7 0 0 1 28 178 M30 178 A7 7 0 0 1 42 178" strokeWidth="0.7" />
        <path d="M14 178 V188 M28 178 V188 M42 178 V188" strokeWidth="0.6" opacity="0.7" />
      </g>

      {/* Berges claires qui s'estompent vers le vélin */}
      <path
        d="M0 222 C 40 216 80 224 120 218 S 180 214 200 220 V280 H0 Z"
        fill={`url(#${bankId})`}
      />
      <g fill="none" stroke="var(--color-jour-feuille-profonde)" strokeWidth="0.6" opacity="0.4">
        <path d="M22 246 L26 238 M30 248 L32 240 M168 246 L164 238 M160 248 L158 240" />
        <path d="M60 258 C 72 252 84 256 96 252 M108 252 C 120 256 132 252 144 258" />
      </g>

      {/* Ornement : géométrie de fort en étoile */}
      <rect
        x="7"
        y="7"
        width="186"
        height="266"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.45"
      />
      <g fill="none" stroke="var(--color-brass-deep)" strokeWidth="0.9" opacity="0.65">
        <path d="M8 8 L34 14 L14 34 Z" />
        <path d="M192 8 L166 14 L186 34 Z" />
        <path d="M8 272 L34 266 L14 246 Z" />
        <path d="M192 272 L166 266 L186 246 Z" />
      </g>
      <g fill="var(--color-jour-terre)" opacity="0.65">
        <circle cx="16" cy="16" r="1.4" />
        <circle cx="184" cy="16" r="1.4" />
        <circle cx="16" cy="264" r="1.4" opacity="0.5" />
        <circle cx="184" cy="264" r="1.4" opacity="0.5" />
      </g>
      <path
        d="M100 12 L102.5 17.5 L108 20 L102.5 22.5 L100 28 L97.5 22.5 L92 20 L97.5 17.5 Z"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        opacity="0.7"
      />
      <path
        d="M100 10 V16 M100 24 V30 M90 20 H96 M104 20 H110"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.6"
        opacity="0.6"
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 4. Remparts de Saint-Malo — jour                                           */
/* -------------------------------------------------------------------------- */

export function RempartsSaintMaloDayArt() {
  const uid = useId().replace(/:/g, '');
  const skyId = `${uid}-sky`;
  const seaId = `${uid}-sea`;
  const sunId = `${uid}-sun`;
  return (
    <>
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.5" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.72" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <linearGradient id={seaId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-eau)" />
          <stop offset="0.18" stopColor="var(--color-jour-eau-profonde)" />
          <stop offset="0.45" stopColor="var(--color-jour-eau)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <radialGradient id={sunId} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil)" stopOpacity="0.55" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${skyId})`} />

      {/* Soleil, nuages et quelques mouettes */}
      <circle cx="152" cy="46" r="36" fill={`url(#${sunId})`} />
      <circle cx="152" cy="46" r="13" fill="var(--color-jour-soleil-pale)" />
      <circle cx="152" cy="46" r="9" fill="var(--color-jour-soleil)" />
      <g fill="var(--color-vellum)" opacity="0.7">
        <path d="M16 64 C 34 58 54 60 72 64 C 58 68 34 70 16 64 Z" />
        <path d="M86 82 C 104 76 124 78 140 82 C 124 86 102 88 86 82 Z" />
        <path d="M150 96 C 162 92 176 93 188 96 C 176 99 162 99 150 96 Z" />
      </g>

      {/* Mer verdigris lumineuse, apaisée vers le bas */}
      <rect x="0" y="126" width="200" height="154" fill={`url(#${seaId})`} />
      <path d="M0 126 H200" stroke="var(--color-vellum)" strokeWidth="0.8" opacity="0.65" />
      <g fill="none" strokeLinecap="round">
        <path
          d="M0 131 C 10 128 18 134 28 131 S 46 128 56 131 S 74 134 84 131 S 102 128 112 131 S 130 134 140 131 S 158 128 168 131 S 186 134 200 131"
          stroke="var(--color-vellum)"
          strokeWidth="0.7"
          opacity="0.55"
        />
        <path
          d="M0 140 C 8 136 16 144 26 140 S 42 136 50 140"
          stroke="var(--color-jour-soleil-pale)"
          strokeWidth="0.8"
          opacity="0.7"
        />
        <path
          d="M0 150 C 10 146 18 154 28 150 S 40 146 48 150"
          stroke="var(--color-vellum)"
          strokeWidth="0.8"
          opacity="0.55"
        />
        <path
          d="M0 176 C 8 171 18 181 28 176 S 42 171 52 176"
          stroke="var(--color-jour-eau-profonde)"
          strokeWidth="1"
          opacity="0.55"
        />
        <path
          d="M0 196 C 10 190 22 202 36 196 S 52 190 62 196"
          stroke="var(--color-vellum)"
          strokeWidth="0.9"
          opacity="0.55"
        />
        <path
          d="M0 218 C 12 212 24 224 40 218 S 58 212 72 218"
          stroke="var(--color-vellum-edge)"
          strokeWidth="1"
          opacity="0.6"
        />
        <path
          d="M0 244 C 14 238 28 250 46 244 S 64 238 78 244"
          stroke="var(--color-jour-eau-profonde)"
          strokeWidth="0.8"
          opacity="0.25"
        />
        <path
          d="M10 264 C 22 258 34 268 50 262"
          stroke="var(--color-vellum-edge)"
          strokeWidth="0.9"
          opacity="0.65"
        />
        <path
          d="M150 222 C 162 216 174 226 190 220"
          stroke="var(--color-vellum)"
          strokeWidth="0.8"
          opacity="0.4"
        />
        <path
          d="M120 244 C 140 236 164 250 198 240"
          stroke="var(--color-vellum-edge)"
          strokeWidth="0.9"
          opacity="0.55"
        />
      </g>

      {/* Voilier corsaire */}
      <path d="M20 144 V106" stroke="var(--color-brass-deep)" strokeWidth="0.9" />
      <path d="M32 146 V112" stroke="var(--color-brass-deep)" strokeWidth="0.9" />
      <path d="M44 148 L54 140" stroke="var(--color-brass-deep)" strokeWidth="0.8" />
      <path
        d="M14 116 C 18 112 23 112 26 116 L 26 138 C 22 142 16 142 13 138 Z"
        fill="var(--color-jour-pierre)"
        opacity="0.95"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M26 120 C 31 116 36 116 40 120 L 39 142 C 35 146 29 146 26 142 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path d="M44 144 L52 140 L46 128 Z" fill="var(--color-jour-pierre)" opacity="0.9" />
      <path d="M20 106 L28 109 L20 112 Z" fill="var(--color-jour-terre)" />
      <path
        d="M8 150 C 16 156 34 157 44 150 L 41 144 H 12 Z"
        fill="var(--color-jour-terre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.6"
      />
      <g fill="var(--color-jour-pierre)" opacity="0.85">
        <circle cx="18" cy="148" r="1" />
        <circle cx="26" cy="149" r="1" />
        <circle cx="34" cy="148" r="1" />
      </g>
      <path
        d="M4 154 C 12 150 20 158 30 154 S 42 150 50 154"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.8"
        opacity="0.75"
      />

      {/* Remparts de granite clair */}
      {/* Courtine gauche */}
      <rect
        x="0"
        y="156"
        width="54"
        height="52"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <rect x="0" y="156" width="54" height="4" fill="var(--color-jour-pierre-ombre)" />
      <g fill="var(--color-jour-pierre-ombre)" stroke="var(--color-brass-deep)" strokeWidth="0.5">
        <rect x="1" y="151" width="6" height="5" />
        <rect x="10" y="151" width="6" height="5" />
        <rect x="19" y="151" width="6" height="5" />
        <rect x="28" y="151" width="6" height="5" />
        <rect x="37" y="151" width="6" height="5" />
        <rect x="46" y="151" width="6" height="5" />
      </g>
      <g fill="var(--color-jour-eau-profonde)" stroke="var(--color-brass-deep)" strokeWidth="0.5">
        <rect x="12" y="166" width="3" height="9" rx="1.5" />
        <rect x="34" y="174" width="3" height="8" rx="1.5" />
      </g>
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.5" opacity="0.5">
        <path d="M0 174 H54 M0 190 H54 M8 160 V174 M24 174 V190 M42 160 V174" />
      </g>

      {/* Tour A avec porte */}
      <path
        d="M52 206 V108 Q52 96 70 96 Q88 96 88 108 V206 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.9"
      />
      <path d="M52 206 V108 Q52 96 70 96 V206 Z" fill="var(--color-jour-pierre)" opacity="0.7" />
      <rect
        x="50"
        y="96"
        width="40"
        height="7"
        rx="1"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <g fill="var(--color-jour-pierre-ombre)" stroke="var(--color-brass-deep)" strokeWidth="0.6">
        <rect x="51" y="90" width="6" height="6" />
        <rect x="62" y="90" width="6" height="6" />
        <rect x="73" y="90" width="6" height="6" />
        <rect x="83" y="90" width="6" height="6" />
      </g>
      {/* Porte fortifiée */}
      <path
        d="M63 198 V178 A7 7 0 0 1 77 178 V198 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="1"
      />
      <g fill="none" stroke="var(--color-brass-pale)" strokeWidth="0.5" opacity="0.8">
        <path d="M67 198 V174 M71 198 V171 M75 198 V174 M63 182 H77 M63 190 H77" />
      </g>
      <g fill="var(--color-jour-eau-profonde)" stroke="var(--color-brass-deep)" strokeWidth="0.5">
        <rect x="65" y="116" width="3" height="10" rx="1.5" />
        <rect x="72" y="132" width="3" height="10" rx="1.5" />
        <rect x="65" y="148" width="3" height="9" rx="1.5" />
      </g>
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.5" opacity="0.5">
        <path d="M52 128 Q70 124 88 128 M52 154 Q70 150 88 154 M52 180 Q70 176 88 180" />
        <path d="M60 110 V128 M78 128 V154 M62 154 V180 M78 180 V198" />
      </g>

      {/* Courtine centrale */}
      <rect
        x="88"
        y="138"
        width="40"
        height="68"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <rect x="88" y="138" width="40" height="4" fill="var(--color-jour-pierre-ombre)" />
      <g fill="var(--color-jour-pierre-ombre)" stroke="var(--color-brass-deep)" strokeWidth="0.5">
        <rect x="89" y="133" width="6.5" height="5" />
        <rect x="99" y="133" width="6.5" height="5" />
        <rect x="109" y="133" width="6.5" height="5" />
        <rect x="119" y="133" width="6.5" height="5" />
      </g>
      <g fill="var(--color-jour-eau-profonde)" stroke="var(--color-brass-deep)" strokeWidth="0.5">
        <rect x="100" y="154" width="3" height="9" rx="1.5" />
        <rect x="114" y="162" width="3" height="8" rx="1.5" />
      </g>
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.5" opacity="0.5">
        <path d="M88 170 H128 M88 190 H128 M98 142 V170 M118 142 V190" />
      </g>

      {/* Tour B et échauguette */}
      <path
        d="M128 208 V98 Q128 84 152 84 Q176 84 176 98 V208 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.9"
      />
      <path d="M128 208 V98 Q128 84 152 84 V208 Z" fill="var(--color-jour-pierre)" opacity="0.7" />
      <rect
        x="126"
        y="88"
        width="52"
        height="8"
        rx="1"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <g fill="var(--color-jour-pierre-ombre)" stroke="var(--color-brass-deep)" strokeWidth="0.6">
        <rect x="127" y="81" width="7" height="7" />
        <rect x="138" y="81" width="7" height="7" />
        <rect x="149" y="81" width="7" height="7" />
        <rect x="160" y="81" width="7" height="7" />
        <rect x="171" y="81" width="5" height="7" />
      </g>
      <rect
        x="145"
        y="66"
        width="14"
        height="20"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path
        d="M142 66 L152 52 L162 66 Z"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.7"
      />
      <path d="M152 52 V44" stroke="var(--color-brass-deep)" strokeWidth="0.9" />
      <path d="M152 45 L164 48 L152 51 Z" fill="var(--color-jour-terre)" />
      <rect
        x="150"
        y="70"
        width="4"
        height="8"
        rx="2"
        fill="var(--color-jour-eau-profonde)"
        opacity="0.75"
      />
      <circle
        cx="152"
        cy="128"
        r="5.5"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.6"
      />
      <path d="M152 123 V133 M147 128 H157" stroke="var(--color-brass-deep)" strokeWidth="0.4" />
      <g fill="var(--color-jour-eau-profonde)" stroke="var(--color-brass-deep)" strokeWidth="0.5">
        <rect x="136" y="108" width="3" height="11" rx="1.5" />
        <rect x="160" y="108" width="3" height="11" rx="1.5" />
        <rect x="136" y="146" width="3" height="11" rx="1.5" />
        <rect x="160" y="146" width="3" height="11" rx="1.5" />
      </g>
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.5" opacity="0.5">
        <path d="M128 176 Q152 170 176 176 M128 126 Q152 120 176 126 M128 200 Q152 194 176 200" />
        <path d="M140 98 V126 M164 98 V126 M140 176 V208 M164 176 V208" />
      </g>

      {/* Courtine droite */}
      <rect
        x="176"
        y="122"
        width="24"
        height="86"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <rect x="176" y="122" width="24" height="4" fill="var(--color-jour-pierre-ombre)" />
      <g fill="var(--color-jour-pierre-ombre)" stroke="var(--color-brass-deep)" strokeWidth="0.5">
        <rect x="177" y="117" width="6" height="5" />
        <rect x="186" y="117" width="6" height="5" />
        <rect x="195" y="117" width="5" height="5" />
      </g>
      <rect
        x="186"
        y="140"
        width="3"
        height="9"
        rx="1.5"
        fill="var(--color-jour-eau-profonde)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.5" opacity="0.5">
        <path d="M176 160 H200 M176 186 H200" />
      </g>

      {/* Rochers et eau claire au pied des remparts */}
      <path
        d="M0 214 C 12 206 26 208 38 214 L 48 222 H0 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.5"
      />
      <path
        d="M176 210 C 186 204 196 206 200 210 V224 H176 Z"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.5"
      />
      <path
        d="M0 222 C 40 216 80 224 120 219 S 180 216 200 221 V280 H0 Z"
        fill="var(--color-jour-brume)"
        opacity="0.7"
      />
      <path
        d="M0 222 C 40 216 80 224 120 219 S 180 216 200 221"
        fill="none"
        stroke="var(--color-vellum)"
        strokeWidth="0.8"
        opacity="0.8"
      />
      <g fill="none" stroke="var(--color-jour-eau-profonde)" strokeWidth="0.8" opacity="0.35">
        <path d="M24 236 C 34 230 46 240 60 234" />
        <path d="M128 238 C 142 232 154 242 170 236" />
        <path d="M74 254 C 88 248 102 258 118 252" />
      </g>

      {/* Mouettes */}
      <g
        fill="none"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.9"
        opacity="0.7"
        strokeLinecap="round"
      >
        <path d="M68 60 q4 -4 8 -1 q4 -3 8 1" />
        <path d="M116 46 q3 -3 6 -1 q3 -3 6 1" />
        <path d="M90 80 q3 -3 6 -1 q3 -3 6 1" />
        <path d="M170 68 q4 -4 8 -1 q4 -3 8 1" />
        <path d="M34 86 q3 -3 6 -1 q3 -3 6 1" />
      </g>

      {/* Ornement : cordage, créneaux et vagues */}
      <g fill="none" stroke="var(--color-brass-deep)" strokeWidth="0.8" opacity="0.48">
        <path d="M0 11 Q 5 5 10 11 T 20 11 T 30 11 T 40 11 T 50 11 T 60 11 T 70 11 T 80 11 T 90 11 T 100 11 T 110 11 T 120 11 T 130 11 T 140 11 T 150 11 T 160 11 T 170 11 T 180 11 T 190 11 T 200 11" />
        <path d="M0 15 Q 5 21 10 15 T 20 15 T 30 15 T 40 15 T 50 15 T 60 15 T 70 15 T 80 15 T 90 15 T 100 15 T 110 15 T 120 15 T 130 15 T 140 15 T 150 15 T 160 15 T 170 15 T 180 15 T 190 15 T 200 15" />
      </g>
      <g fill="none" stroke="var(--color-brass-deep)" strokeWidth="0.8" opacity="0.62">
        <path d="M8 8 H32 V14 H14 V32 H8 Z" />
        <path d="M192 8 H168 V14 H186 V32 H192 Z" />
        <path d="M8 272 H32 V266 H14 V248 H8 Z" />
        <path d="M192 272 H168 V266 H186 V248 H192 Z" />
      </g>
      <g fill="var(--color-jour-terre)" opacity="0.65">
        <circle cx="11" cy="11" r="1.2" />
        <circle cx="189" cy="11" r="1.2" />
        <circle cx="11" cy="269" r="1.2" opacity="0.55" />
        <circle cx="189" cy="269" r="1.2" opacity="0.55" />
      </g>
      <g
        fill="none"
        stroke="var(--color-verdigris)"
        strokeWidth="1"
        opacity="0.65"
        strokeLinecap="round"
      >
        <path d="M18 264 C 18 254 32 252 36 260 C 38 266 30 269 28 263" />
        <path d="M182 264 C 182 254 168 252 164 260 C 162 266 170 269 172 263" />
      </g>
      <rect
        x="7"
        y="7"
        width="186"
        height="266"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.38"
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 5. Alignements de Carnac — jour                                            */
/* -------------------------------------------------------------------------- */

export function AlignementsCarnacDayArt() {
  const uid = useId().replace(/:/g, '');
  const skyId = `${uid}-sky`;
  const landId = `${uid}-land`;
  const glowId = `${uid}-glow`;
  return (
    <>
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.38" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.58" stopColor="var(--color-jour-horizon)" />
          <stop offset="0.74" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <linearGradient id={landId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-feuille)" />
          <stop offset="0.45" stopColor="var(--color-jour-feuille)" />
          <stop offset="0.78" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <radialGradient id={glowId} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil)" stopOpacity="0.5" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${skyId})`} />

      {/* Soleil, nuages et brume matinale */}
      <circle cx="148" cy="62" r="34" fill={`url(#${glowId})`} />
      <circle cx="148" cy="62" r="13" fill="var(--color-jour-soleil-pale)" />
      <circle cx="148" cy="62" r="9" fill="var(--color-jour-soleil)" />
      <g fill="var(--color-vellum)" opacity="0.62">
        <path d="M14 32 C 28 26 44 27 58 31 C 46 35 28 36 14 32 Z" />
        <path d="M74 46 C 86 41 100 42 114 46 C 102 50 86 50 74 46 Z" />
        <path d="M156 26 C 166 22 178 23 188 26 C 178 29 166 29 156 26 Z" />
      </g>

      {/* Lande lointaine et brume */}
      <path
        d="M0 164 C 40 158 74 162 104 158 S 170 160 200 154 V280 H0 Z"
        fill={`url(#${landId})`}
      />
      <g fill="var(--color-vellum)" opacity="0.38">
        <ellipse cx="100" cy="152" rx="70" ry="9" />
        <ellipse cx="152" cy="166" rx="40" ry="6" />
        <ellipse cx="42" cy="146" rx="36" ry="7" />
      </g>

      {/* Rangée lointaine vers le point de fuite */}
      <g
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.4"
        strokeOpacity="0.5"
        opacity="0.8"
      >
        <path d="M90 164 L89.5 156 L92 152 L95 155 L94.5 164 Z" />
        <path d="M97 162 L96.8 155 L99 152 L101 155 L100.5 162 Z" />
        <path d="M103 162 L103 155 L105 152 L107.5 155 L107 162 Z" />
        <path d="M110 164 L110 156 L112 152.5 L114.5 156 L114 164 Z" />
        <path d="M116 166 L116.5 158 L118 154 L120.5 157 L120 166 Z" />
      </g>

      {/* Rangées de menhirs en perspective */}
      <g
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="0.7"
        strokeOpacity="0.75"
      >
        {/* Rangée de gauche */}
        <path d="M12 206 L8 172 L11 138 L9 120 L15 113 L22 118 L24 146 L23 178 L26 206 Z" />
        <path d="M38 196 L35 170 L38 148 L41 134 L48 132 L51 148 L50 172 L52 196 Z" />
        <path d="M58 188 L56 168 L58 154 L62 144 L67 144 L69 158 L70 188 Z" />
        <path d="M74 178 L73 164 L75 154 L79 147 L83 149 L84 162 L84.5 178 Z" />
        <path d="M86 170 L85.5 160 L87 154 L91 150 L93 154 L93.5 170 Z" />
        {/* Rangée de droite */}
        <path d="M172 206 L170 172 L171 136 L176 112 L184 116 L187 144 L188 178 L190 206 Z" />
        <path d="M150 196 L148 172 L150 148 L154 131 L161 132 L163 150 L163 174 L165 196 Z" />
        <path d="M132 188 L131 170 L133 155 L137 143 L143 145 L144 160 L145 188 Z" />
        <path d="M116 178 L115.5 166 L117 154 L121 147 L125 150 L126 164 L126.5 178 Z" />
        <path d="M104 170 L103.5 160 L105 154 L109 150 L111 154 L111.5 170 Z" />
      </g>
      {/* Faces éclairées des grands menhirs */}
      <g fill="var(--color-jour-soleil-pale)" opacity="0.6">
        <path d="M12 204 L9 170 L12 138 L10 121 L14 115 L15 124 L13 142 L14 174 L16 204 Z" />
        <path d="M172 204 L172 170 L174 138 L177 115 L180 118 L180 144 L179 178 L181 204 Z" />
      </g>

      {/* Grand menhir central */}
      <path
        d="M84 194 L80 166 L84 134 L80 108 L85 82 L94 64 L102 70 L107 96 L105 128 L111 162 L113 194 Z"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-terre)"
        strokeWidth="1"
      />
      <path
        d="M87 188 L84 160 L86 132 L83 106 L88 84 L95 67 L96 80 L91 106 L92 138 L89 166 L92 190 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.7"
      />
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.8" opacity="0.7">
        <path d="M98 88 L94 110 L100 126 M102 146 L95 160 L100 176" />
      </g>
      <g fill="none" stroke="var(--color-brass-deep)" opacity="0.5">
        <circle cx="99" cy="112" r="4.5" />
        <circle cx="99" cy="112" r="8" opacity="0.7" />
      </g>
      <g fill="var(--color-jour-terre)" opacity="0.6">
        <circle cx="91" cy="122" r="1.1" />
        <circle cx="104" cy="134" r="1" />
        <circle cx="96" cy="148" r="1.1" />
      </g>
      <ellipse cx="90" cy="140" rx="3" ry="5" fill="var(--color-verdigris)" opacity="0.45" />
      <ellipse cx="104" cy="168" rx="2.5" ry="4" fill="var(--color-verdigris)" opacity="0.4" />
      <ellipse
        cx="98"
        cy="193"
        rx="26"
        ry="5"
        fill="var(--color-jour-feuille-profonde)"
        opacity="0.22"
      />

      {/* Sol : bruyères, herbes et reflets dorés */}
      <g>
        <ellipse cx="46" cy="198" rx="16" ry="4" fill="var(--color-jour-terre)" opacity="0.35" />
        <ellipse cx="150" cy="202" rx="18" ry="4" fill="var(--color-jour-terre)" opacity="0.35" />
        <ellipse cx="100" cy="176" rx="22" ry="4" fill="var(--color-verdigris)" opacity="0.35" />
        <ellipse cx="176" cy="188" rx="12" ry="3" fill="var(--color-jour-soleil)" opacity="0.4" />
        <ellipse cx="24" cy="186" rx="12" ry="3" fill="var(--color-jour-soleil)" opacity="0.4" />
      </g>
      <g fill="none" stroke="var(--color-jour-feuille-profonde)" strokeWidth="0.5" opacity="0.55">
        <path d="M14 214 L18 208 M22 216 L24 210 M160 212 L164 206 M170 214 L172 208 M96 200 L98 194 M104 200 L106 194 M36 208 L38 202 M164 206 L166 200" />
      </g>
      <g fill="none" stroke="var(--color-jour-feuille-profonde)" strokeWidth="0.6" opacity="0.35">
        <path d="M0 216 C 30 210 60 214 90 212 M110 212 C 140 208 170 212 200 206" />
        <path d="M0 234 C 40 228 90 232 130 228 S 180 230 200 226" />
        <path d="M0 254 C 40 248 80 252 120 248 S 170 250 200 246" />
      </g>
      <g fill="none" stroke="var(--color-vellum-edge)" strokeWidth="0.7" opacity="0.65">
        <path d="M14 242 C 40 238 66 242 96 239 M112 240 C 140 236 168 240 192 237" />
        <path d="M26 264 C 54 260 86 264 118 261 M134 262 C 158 258 178 262 196 259" />
      </g>

      {/* Ornement : cercles mégalithiques et frise de trilithons */}
      <g fill="none" stroke="var(--color-brass-deep)">
        <path d="M40 8 A32 32 0 0 1 8 40" strokeWidth="0.7" opacity="0.5" />
        <path d="M36 8 A28 28 0 0 1 8 36" strokeWidth="3" strokeDasharray="3 3" opacity="0.42" />
        <path d="M160 8 A32 32 0 0 0 192 40" strokeWidth="0.7" opacity="0.5" />
        <path d="M164 8 A28 28 0 0 0 192 36" strokeWidth="3" strokeDasharray="3 3" opacity="0.42" />
        <path d="M40 272 A32 32 0 0 0 8 240" strokeWidth="0.7" opacity="0.32" />
        <path d="M36 272 A28 28 0 0 0 8 244" strokeWidth="3" strokeDasharray="3 3" opacity="0.3" />
        <path d="M160 272 A32 32 0 0 1 192 240" strokeWidth="0.7" opacity="0.32" />
        <path
          d="M164 272 A28 28 0 0 1 192 244"
          strokeWidth="3"
          strokeDasharray="3 3"
          opacity="0.3"
        />
      </g>
      <path
        d="M34 274 V267 H40 V274 M52 274 V267 H58 V274 M70 274 V267 H76 V274 M88 274 V267 H94 V274 M106 274 V267 H112 V274 M124 274 V267 H130 V274 M142 274 V267 H148 V274 M160 274 V267 H166 V274"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        opacity="0.42"
      />
      <rect
        x="7"
        y="7"
        width="186"
        height="266"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.38"
      />
    </>
  );
}

/* -------------------------------------------------------------------------- */
/* 6. Château de Chambord — jour                                              */
/* -------------------------------------------------------------------------- */

export function ChateauChambordDayArt() {
  const uid = useId().replace(/:/g, '');
  const skyId = `${uid}-sky`;
  const lawnId = `${uid}-lawn`;
  const glowId = `${uid}-glow`;
  return (
    <>
      <defs>
        <linearGradient id={skyId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.4" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.62" stopColor="var(--color-jour-horizon)" />
          <stop offset="0.8" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <linearGradient id={lawnId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-feuille)" />
          <stop offset="0.32" stopColor="var(--color-jour-feuille)" />
          <stop offset="0.68" stopColor="var(--color-jour-brume)" />
          <stop offset="1" stopColor="var(--color-vellum)" />
        </linearGradient>
        <radialGradient id={glowId} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil)" stopOpacity="0.5" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${skyId})`} />
      <circle cx="100" cy="132" r="72" fill={`url(#${glowId})`} />

      {/* Soleil et nuages */}
      <circle cx="162" cy="42" r="32" fill={`url(#${glowId})`} />
      <circle cx="162" cy="42" r="12" fill="var(--color-jour-soleil-pale)" />
      <circle cx="162" cy="42" r="8.5" fill="var(--color-jour-soleil)" />
      <g fill="var(--color-vellum)" opacity="0.64">
        <path d="M16 32 C 30 26 46 27 60 31 C 48 35 30 36 16 32 Z" />
        <path d="M74 46 C 86 41 100 42 114 46 C 102 50 86 50 74 46 Z" />
        <path d="M120 24 C 130 20 142 21 152 24 C 142 27 130 27 120 24 Z" />
      </g>

      {/* Lisière du parc */}
      <g
        fill="var(--color-jour-feuille)"
        stroke="var(--color-jour-feuille-profonde)"
        strokeWidth="0.5"
      >
        <path d="M0 194 V172 C 8 164 18 168 22 160 C 30 162 34 172 42 174 C 38 180 28 184 20 186 Z" />
        <path d="M200 194 V170 C 192 162 182 166 178 158 C 170 160 166 170 158 174 C 162 180 172 184 180 186 Z" />
      </g>
      {/* Pelouse qui s'éclaircit vers le vélin */}
      <path
        d="M0 180 C 30 175 62 178 92 175 S 160 176 200 178 V280 H0 Z"
        fill={`url(#${lawnId})`}
      />
      <path
        d="M0 184 C 40 178 80 182 120 178 S 180 180 200 176 V202 H0 Z"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.35"
      />

      {/* Château de Chambord, pierre claire et toits verdigris */}
      {/* Ailes latérales */}
      <rect
        x="42"
        y="146"
        width="32"
        height="28"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path
        d="M40 146 L48 130 H74 V146 Z"
        fill="var(--color-verdigris)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <rect
        x="126"
        y="146"
        width="32"
        height="28"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path
        d="M126 146 V130 H152 L160 146 Z"
        fill="var(--color-verdigris)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      {/* Lucarnes des ailes */}
      <path
        d="M52 140 L55 133 L58 140 Z"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <path
        d="M142 140 L145 133 L148 140 Z"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
      />
      <rect x="54" y="136" width="2" height="3" fill="var(--color-jour-eau-profonde)" />
      <rect x="144" y="136" width="2" height="3" fill="var(--color-jour-eau-profonde)" />
      {/* Fenêtres des ailes */}
      <g fill="var(--color-jour-eau-profonde)" opacity="0.75">
        <rect x="47" y="155" width="4" height="8" rx="2" />
        <rect x="55" y="155" width="4" height="8" rx="2" />
        <rect x="63" y="155" width="4" height="8" rx="2" />
        <rect x="129" y="155" width="4" height="8" rx="2" />
        <rect x="137" y="155" width="4" height="8" rx="2" />
        <rect x="145" y="155" width="4" height="8" rx="2" />
      </g>
      <g fill="var(--color-jour-ombre)" opacity="0.55">
        <rect x="51" y="166" width="3" height="5" rx="1" />
        <rect x="67" y="166" width="3" height="5" rx="1" />
        <rect x="133" y="166" width="3" height="5" rx="1" />
        <rect x="149" y="166" width="3" height="5" rx="1" />
      </g>
      {/* Tourelles d'angle */}
      <rect
        x="30"
        y="142"
        width="12"
        height="32"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path
        d="M28 142 L36 114 L44 142 Z"
        fill="var(--color-verdigris)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <circle cx="36" cy="112" r="1.5" fill="var(--color-brass-deep)" />
      <rect x="34" y="152" width="4" height="9" rx="2" fill="var(--color-jour-eau-profonde)" />
      <rect
        x="158"
        y="142"
        width="12"
        height="32"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path
        d="M156 142 L164 114 L172 142 Z"
        fill="var(--color-verdigris)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <circle cx="164" cy="112" r="1.5" fill="var(--color-brass-deep)" />
      <rect x="162" y="152" width="4" height="9" rx="2" fill="var(--color-jour-eau-profonde)" />
      <path
        d="M36 114 L32 142 M36 114 L40 142 M164 114 L160 142 M164 114 L168 142"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
        opacity="0.5"
      />

      {/* Donjon central */}
      <rect
        x="78"
        y="120"
        width="44"
        height="54"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <rect
        x="114"
        y="120"
        width="8"
        height="54"
        fill="var(--color-jour-pierre-ombre)"
        opacity="0.85"
      />
      {/* Tourelles d'angle du donjon */}
      <rect
        x="68"
        y="114"
        width="14"
        height="60"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path
        d="M66 114 L75 82 L84 114 Z"
        fill="var(--color-verdigris)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <circle cx="75" cy="80" r="1.5" fill="var(--color-brass-deep)" />
      <rect
        x="118"
        y="114"
        width="14"
        height="60"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <path
        d="M116 114 L125 82 L134 114 Z"
        fill="var(--color-verdigris)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <circle cx="125" cy="80" r="1.5" fill="var(--color-brass-deep)" />
      <g fill="var(--color-jour-eau-profonde)" opacity="0.75">
        <rect x="72" y="124" width="4" height="9" rx="2" />
        <rect x="72" y="142" width="4" height="9" rx="2" />
        <rect x="124" y="124" width="4" height="9" rx="2" />
        <rect x="124" y="142" width="4" height="9" rx="2" />
      </g>
      <path
        d="M75 82 L71 114 M75 82 L79 114 M125 82 L121 114 M125 82 L129 114"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.45"
        opacity="0.55"
      />

      {/* Lanternon central */}
      <rect
        x="92"
        y="92"
        width="16"
        height="28"
        fill="var(--color-jour-pierre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.8"
      />
      <rect
        x="95"
        y="80"
        width="10"
        height="12"
        fill="var(--color-jour-pierre-ombre)"
        stroke="var(--color-jour-ombre)"
        strokeWidth="0.7"
      />
      <path
        d="M92 80 C 92 68 96 62 100 54 C 104 62 108 68 108 80 Z"
        fill="var(--color-verdigris)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
      />
      <path
        d="M96 80 C 96 70 98 64 100 57 M104 80 C 104 70 102 64 100 57"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
        opacity="0.55"
      />
      <path d="M100 54 V44" stroke="var(--color-brass-deep)" strokeWidth="1" />
      <path
        d="M100 39 L102.5 44 L107 43 L103.5 46 L104 50 H96 L96.5 46 L93 43 L97.5 44 Z"
        fill="var(--color-brass)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.4"
      />
      <g fill="var(--color-jour-eau-profonde)" opacity="0.75">
        <rect x="95" y="97" width="3" height="8" rx="1.5" />
        <rect x="98.5" y="97" width="3" height="8" rx="1.5" />
        <rect x="102" y="97" width="3" height="8" rx="1.5" />
      </g>

      {/* Cheminées Renaissance */}
      <g fill="var(--color-jour-pierre-ombre)" stroke="var(--color-jour-ombre)" strokeWidth="0.5">
        <rect x="50" y="118" width="4" height="14" />
        <rect x="64" y="118" width="4" height="14" />
        <rect x="84" y="106" width="4" height="14" />
        <rect x="112" y="106" width="4" height="14" />
        <rect x="142" y="118" width="4" height="14" />
        <rect x="156" y="118" width="4" height="14" />
      </g>
      <g fill="var(--color-brass)">
        <rect x="48.5" y="116" width="7" height="2.5" />
        <rect x="62.5" y="116" width="7" height="2.5" />
        <rect x="82.5" y="104" width="7" height="2.5" />
        <rect x="110.5" y="104" width="7" height="2.5" />
        <rect x="140.5" y="116" width="7" height="2.5" />
        <rect x="154.5" y="116" width="7" height="2.5" />
      </g>

      {/* Fenêtres et pilastres du donjon */}
      <g fill="var(--color-jour-eau-profonde)" opacity="0.75">
        <rect x="82" y="126" width="4" height="9" rx="2" />
        <rect x="92" y="126" width="4" height="9" rx="2" />
        <rect x="102" y="126" width="4" height="9" rx="2" />
        <rect x="111" y="126" width="4" height="9" rx="2" />
        <rect x="82" y="141" width="4" height="9" rx="2" />
        <rect x="92" y="141" width="4" height="9" rx="2" />
        <rect x="102" y="141" width="4" height="9" rx="2" />
        <rect x="111" y="141" width="4" height="9" rx="2" />
        <rect x="82" y="156" width="4" height="9" rx="2" />
        <rect x="111" y="156" width="4" height="9" rx="2" />
      </g>
      <g fill="var(--color-jour-ombre)" opacity="0.6">
        <rect x="92" y="156" width="4" height="9" rx="2" />
        <rect x="102" y="156" width="4" height="9" rx="2" />
        <rect x="96" y="166" width="8" height="8" rx="4" />
      </g>
      <g fill="none" stroke="var(--color-brass-deep)" strokeWidth="0.5" opacity="0.65">
        <path d="M78 138 H122 M78 153 H122 M78 165 H122 M88 120 V174 M98 120 V174 M108 120 V174" />
      </g>
      {/* Balustrade et degrés */}
      <rect x="26" y="174" width="148" height="3" fill="var(--color-jour-pierre-ombre)" />
      <path d="M26 174 H174" stroke="var(--color-brass-deep)" strokeWidth="0.6" />
      <path d="M90 177 H110 L114 182 H86 Z" fill="var(--color-jour-pierre-ombre)" opacity="0.8" />

      {/* Parterre à la française */}
      <path
        d="M94 177 L106 177 L122 240 H78 Z"
        fill="var(--color-jour-pierre-ombre)"
        opacity="0.45"
      />
      <g fill="none" stroke="var(--color-jour-feuille-profonde)" strokeWidth="0.8" opacity="0.55">
        <path d="M24 204 C 36 196 48 196 60 204 C 48 212 36 212 24 204 Z" />
        <path d="M140 204 C 152 196 164 196 176 204 C 164 212 152 212 140 204 Z" />
        <path d="M36 230 C 52 220 68 220 84 230 C 68 240 52 240 36 230 Z" />
        <path d="M116 230 C 132 220 148 220 164 230 C 148 240 132 240 116 230 Z" />
        <path d="M0 216 H26 M174 216 H200 M0 244 H36 M164 244 H200" />
      </g>
      <g fill="none" stroke="var(--color-jour-terre)" strokeWidth="0.5" opacity="0.5">
        <path d="M20 190 H180" />
        <path d="M60 214 C 70 210 80 210 90 214 M110 214 C 120 210 130 210 140 214" />
        <path d="M60 248 C 76 242 88 242 96 250 M104 250 C 112 242 124 242 140 248" />
      </g>

      {/* Cerf dans la clairière */}
      <ellipse
        cx="130"
        cy="186"
        rx="24"
        ry="8"
        fill="var(--color-jour-feuille-profonde)"
        opacity="0.22"
      />
      <path
        d="M118 182 C 118 178 122 176 127 177 L131 175 L133 171 L136 170 L137 174 L134 177 L133 181 L133 187 L131 187 L131 182 L125 182 L124 187 L122 187 L122 181 Z"
        fill="var(--color-jour-terre)"
      />
      <path
        d="M135 170 L133 166 L130 165 M135 170 L136 166 L139 164 M133 166 L134 163 M136 166 L138 163"
        fill="none"
        stroke="var(--color-jour-terre)"
        strokeWidth="1"
        strokeLinecap="round"
      />

      {/* Ornement : arabesques Renaissance, fleur de lys et salamandre */}
      <g
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        opacity="0.58"
        strokeLinecap="round"
      >
        <path d="M9 56 C 15 40 14 24 27 17 C 36 13 43 18 39 24 C 36 29 29 27 31 21" />
        <path d="M14 42 C 22 40 27 44 24 50 C 21 55 14 53 15 47" />
        <path d="M27 17 C 20 12 12 14 9 20" />
        <path d="M9 36 C 12 36 14 33 13 30" />
      </g>
      <g
        transform="translate(200 0) scale(-1 1)"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        opacity="0.58"
        strokeLinecap="round"
      >
        <path d="M9 56 C 15 40 14 24 27 17 C 36 13 43 18 39 24 C 36 29 29 27 31 21" />
        <path d="M14 42 C 22 40 27 44 24 50 C 21 55 14 53 15 47" />
        <path d="M27 17 C 20 12 12 14 9 20" />
        <path d="M9 36 C 12 36 14 33 13 30" />
      </g>
      <path
        d="M100 8 C 103 13 102.5 17 100 20 C 97.5 17 97 13 100 8 Z M100 19 C 94 20 90 16 91 11 C 95 12 98 15 98 18 Z M100 19 C 106 20 110 16 109 11 C 105 12 102 15 102 18 Z M95 21 H105"
        fill="var(--color-brass-deep)"
        opacity="0.6"
      />
      <g
        fill="none"
        stroke="var(--color-oxide)"
        strokeWidth="1.1"
        strokeLinecap="round"
        opacity="0.7"
      >
        <path d="M156 264 C 164 270 172 266 174 260 C 176 254 184 252 188 257 C 190 260 188 264 184 264" />
        <path d="M156 264 L150 260 M156 264 L151 268 M156 264 L153 271" />
        <path d="M173 262 L170 268 M180 258 L178 264 M184 260 L188 266" />
      </g>
      <circle cx="188" cy="257" r="1.4" fill="var(--color-oxide)" opacity="0.75" />
      <g transform="translate(22 264) scale(0.6)" fill="var(--color-jour-terre)" opacity="0.55">
        <path d="M0 -12 C 4 -5 4 2 0 6 C -4 2 -4 -5 0 -12 Z M0 4 C -8 6 -13 1 -12 -6 C -6 -4 -2 0 -2 3 Z M0 4 C 8 6 13 1 12 -6 C 6 -4 2 0 2 3 Z M-7 8 H7" />
      </g>
      <rect
        x="7"
        y="7"
        width="186"
        height="266"
        fill="none"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.5"
        opacity="0.42"
      />
    </>
  );
}
