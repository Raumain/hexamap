import { useId } from 'react';

/**
 * Les planches diurnes du Patrimoine — lot 4 (planches 19 à 24).
 * Voir `types.ts` pour le contrat d'art : repère 200×280, sans `<svg>`
 * englobant, sans texte, jetons `var(--color-…)` uniquement, aucun aléatoire.
 * Chaque scène reprend la composition de sa jumelle nocturne dans la lumière
 * du jour : ciel clair, soleil chaleureux, ombres colorées douces. La zone
 * basse (y > 185) s'éclaircit vers la brume et le vélin pour porter l'encre
 * foncée de la carte de jour ; l'ornement de cadre reste visible.
 */

export function PalaisDesPapesDayArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const glow = `${uid}-glow`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.44" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.74" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <radialGradient id={glow} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="var(--color-jour-soleil)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-brume)" stopOpacity="0" />
          <stop offset="0.55" stopColor="var(--color-jour-brume)" stopOpacity="0.8" />
          <stop offset="1" stopColor="var(--color-vellum)" stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${sky})`} />
      {/* Soleil et nuages légers */}
      <circle cx="156" cy="42" r="34" fill={`url(#${glow})`} />
      <circle cx="156" cy="42" r="14" fill="var(--color-jour-soleil)" />
      <circle cx="152" cy="38" r="5" fill="var(--color-jour-soleil-pale)" opacity="0.8" />
      <g fill="var(--color-vellum)" opacity="0.75">
        <path d="M20 58 C 28 50, 42 50, 50 56 C 56 52, 68 54, 70 62 C 62 66, 28 66, 20 58 Z" />
        <path
          d="M96 34 C 102 28, 112 28, 118 33 C 124 30, 134 32, 136 38 C 128 42, 102 42, 96 34 Z"
          opacity="0.7"
        />
      </g>
      <g stroke="var(--color-brass-pale)" strokeWidth="0.7" fill="none" opacity="0.5">
        <path d="M34 74 q 4 -3 8 0 q 4 -3 8 0" />
        <path d="M120 76 q 3 -2.5 6 0 q 3 -2.5 6 0" />
      </g>
      {/* Collines et ville lointaine */}
      <path
        d="M0 150 C 30 142, 60 148, 90 145 C 120 142, 160 146, 200 142 V176 H0 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.55"
      />
      {/* Forteresse : ailes, tours et donjon */}
      <rect x="22" y="112" width="36" height="64" fill="var(--color-jour-pierre)" />
      <path
        d="M22 112 V106 H28 V112 H32 V106 H38 V112 H42 V106 H48 V112 H52 V106 H58 V112"
        fill="var(--color-jour-pierre)"
      />
      <rect x="30" y="76" width="22" height="40" fill="var(--color-jour-pierre)" />
      <path
        d="M30 76 V70 H36 V76 H39 V70 H44 V76 H47 V70 H52 V76"
        fill="var(--color-jour-pierre)"
      />
      <rect
        x="44"
        y="76"
        width="8"
        height="40"
        fill="var(--color-jour-pierre-ombre)"
        opacity="0.6"
      />
      <rect x="64" y="58" width="72" height="112" fill="var(--color-jour-pierre)" />
      <path
        d="M64 58 V52 H71 V58 H75 V52 H82 V58 H86 V52 H93 V58 H97 V52 H104 V58 H108 V52 H115 V58 H119 V52 H126 V58 H130 V52 H136 V58"
        fill="var(--color-jour-pierre)"
      />
      <rect
        x="110"
        y="58"
        width="26"
        height="112"
        fill="var(--color-jour-pierre-ombre)"
        opacity="0.55"
      />
      <rect x="86" y="32" width="28" height="32" fill="var(--color-jour-pierre)" />
      <path
        d="M86 32 V26 H92 V32 H95 V26 H101 V32 H104 V26 H110 V32 V26 H114 V32"
        fill="var(--color-jour-pierre)"
      />
      <rect x="136" y="108" width="42" height="68" fill="var(--color-jour-pierre)" />
      <path
        d="M136 108 V102 H142 V108 H148 V102 H154 V108 H160 V102 H166 V108 H172 V102 H178 V108"
        fill="var(--color-jour-pierre)"
      />
      <rect x="148" y="80" width="20" height="34" fill="var(--color-jour-pierre)" />
      <path
        d="M148 80 V74 H153 V80 H156 V74 H161 V80 H164 V74 H168 V80"
        fill="var(--color-jour-pierre)"
      />
      <rect
        x="160"
        y="80"
        width="8"
        height="34"
        fill="var(--color-jour-pierre-ombre)"
        opacity="0.55"
      />
      {/* Appareil de pierre et contreforts */}
      <g stroke="var(--color-jour-terre)" strokeWidth="0.7" opacity="0.45" fill="none">
        <path d="M64 122 H136 M64 140 H136 M64 156 H136" />
        <path d="M22 128 H58 M136 124 H178 M136 144 H178" />
        <path d="M30 92 H52 M148 94 H168" />
      </g>
      <g stroke="var(--color-brass-deep)" strokeWidth="0.9" opacity="0.4" fill="none">
        <path d="M70 58 V170 M130 58 V170 M38 76 V112 M156 80 V112" />
        <path d="M64 104 H136" strokeWidth="1.4" />
      </g>
      {/* Mâchicoulis */}
      <g fill="var(--color-jour-pierre-ombre)" opacity="0.9">
        <path d="M66 105 h4 v4 h-4 z M73 105 h4 v4 h-4 z M80 105 h4 v4 h-4 z M87 105 h4 v4 h-4 z M94 105 h4 v4 h-4 z M101 105 h4 v4 h-4 z M108 105 h4 v4 h-4 z M115 105 h4 v4 h-4 z M122 105 h4 v4 h-4 z M129 105 h4 v4 h-4 z" />
      </g>
      {/* Vitrail central : rosace */}
      <circle cx="100" cy="84" r="11" fill="var(--color-jour-soleil)" opacity="0.28" />
      <circle cx="100" cy="84" r="7" fill="var(--color-jour-eau-profonde)" opacity="0.55" />
      <g stroke="var(--color-brass-deep)" strokeWidth="0.7" fill="none" opacity="0.8">
        <circle cx="100" cy="84" r="4" />
        <path d="M100 77 V91 M93 84 H107 M95 79 L105 89 M105 79 L95 89" />
      </g>
      {/* Hautes fenêtres gothiques */}
      <g fill="var(--color-jour-eau-profonde)" opacity="0.55">
        <path d="M78 130 V110 Q78 105 82 102 Q86 105 86 110 V130 Z" />
        <path d="M96 130 V110 Q96 105 100 102 Q104 105 104 110 V130 Z" />
        <path d="M114 130 V110 Q114 105 118 102 Q122 105 122 110 V130 Z" />
        <path d="M95 48 V38 Q95 34 100 31 Q105 34 105 38 V48 Z" />
        <path d="M34 102 V88 Q34 84 37 82 Q40 84 40 88 V102 Z" />
        <path d="M44 102 V88 Q44 84 47 82 Q50 84 50 88 V102 Z" opacity="0.75" />
        <path d="M152 118 V104 Q152 100 155 98 Q158 100 158 104 V118 Z" />
        <path d="M163 118 V104 Q163 100 166 98 Q168 100 168 104 V118 Z" opacity="0.75" />
      </g>
      <g stroke="var(--color-brass-deep)" strokeWidth="0.6" fill="none" opacity="0.65">
        <path d="M78 130 V110 Q78 105 82 102 Q86 105 86 110 V130" />
        <path d="M96 130 V110 Q96 105 100 102 Q104 105 104 110 V130" />
        <path d="M114 130 V110 Q114 105 118 102 Q122 105 122 110 V130" />
      </g>
      {/* Petites arcatures basses */}
      <g stroke="var(--color-brass-deep)" strokeWidth="0.7" fill="none" opacity="0.55">
        <path d="M72 160 V150 Q72 147 75 145 Q78 147 78 150 V160" />
        <path d="M82 160 V150 Q82 147 85 145 Q88 147 88 150 V160" />
        <path d="M122 160 V150 Q122 147 125 145 Q128 147 128 150 V160" />
        <path d="M40 162 V152 Q40 149 43 147 Q46 149 46 152 V162" opacity="0.6" />
      </g>
      {/* Le Rhône */}
      <rect x="0" y="170" width="200" height="34" fill="var(--color-jour-eau)" opacity="0.8" />
      <path
        d="M0 170 H200"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.8"
        opacity="0.7"
      />
      <g stroke="var(--color-jour-eau-profonde)" strokeWidth="1" fill="none" opacity="0.55">
        <path d="M8 176 q 6 -2 12 0 t 12 0 t 12 0" />
        <path d="M140 179 q 6 -2 12 0 t 12 0 t 12 0 t 12 0" />
        <path d="M20 185 q 8 -2 16 0 t 16 0" opacity="0.6" />
      </g>
      {/* Reflets clairs sur l'eau */}
      <g stroke="var(--color-jour-soleil-pale)" strokeWidth="1.2" opacity="0.65" fill="none">
        <path d="M82 178 V192" />
        <path d="M100 178 V195" />
        <path d="M118 178 V192" />
      </g>
      {/* Le pont d'Avignon et sa chapelle */}
      <g>
        <rect x="14" y="164" width="172" height="2.6" fill="var(--color-jour-terre)" />
        <rect x="14" y="163" width="172" height="1.2" fill="var(--color-brass)" opacity="0.7" />
        <g fill="var(--color-jour-terre)">
          <rect x="30" y="166" width="4" height="13" />
          <rect x="54" y="166" width="4" height="13" />
          <rect x="78" y="166" width="4" height="13" />
          <rect x="110" y="166" width="4" height="13" />
          <rect x="134" y="166" width="4" height="13" />
          <rect x="158" y="166" width="4" height="13" />
        </g>
        <g stroke="var(--color-jour-terre)" strokeWidth="2.4" fill="none">
          <path d="M34 178 A 10 8 0 0 1 54 178" />
          <path d="M58 178 A 10 8 0 0 1 78 178" />
          <path d="M82 178 A 12 9 0 0 1 110 178" />
          <path d="M114 178 A 10 8 0 0 1 134 178" />
          <path d="M138 178 A 10 8 0 0 1 158 178" />
          <path d="M162 178 A 8 7 0 0 1 178 178" />
        </g>
        <rect x="92" y="156" width="14" height="8" fill="var(--color-jour-pierre)" />
        <path
          d="M90 156 L99 148 L108 156 Z"
          fill="var(--color-jour-terre)"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.6"
        />
        <path d="M99 148 V141" stroke="var(--color-brass-deep)" strokeWidth="0.8" />
      </g>
      {/* Voile clair de la zone basse */}
      <rect x="0" y="176" width="200" height="104" fill={`url(#${fade})`} />
      <g stroke="var(--color-jour-eau)" strokeWidth="0.8" fill="none" opacity="0.5">
        <path d="M12 206 q 8 -2 16 0 t 16 0 t 12 0" />
        <path d="M132 214 q 8 -2 16 0 t 16 0" />
      </g>
      {/* Ornement : arc gothique, trèfles et clés croisées */}
      <g fill="none">
        <path
          d="M10 192 V74 Q10 26 100 12 Q190 26 190 74 V192"
          stroke="var(--color-brass-deep)"
          strokeWidth="1"
          opacity="0.6"
        />
        <path
          d="M14 188 V76 Q14 32 100 18 Q186 32 186 76 V188"
          stroke="var(--color-verdigris)"
          strokeWidth="0.6"
          opacity="0.45"
        />
        {/* Frise de petites ogives */}
        <g stroke="var(--color-jour-terre)" strokeWidth="0.8" opacity="0.65">
          <path d="M56 216 V210 Q56 207 60 205 Q64 207 64 210 V216" />
          <path d="M64 216 V210 Q64 207 68 205 Q72 207 72 210 V216" />
          <path d="M128 216 V210 Q128 207 132 205 Q136 207 136 210 V216" />
          <path d="M136 216 V210 Q136 207 140 205 Q144 207 144 210 V216" />
        </g>
      </g>
      {/* Trèfles de coin */}
      <g
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        fill="var(--color-jour-terre)"
        opacity="0.8"
      >
        <g transform="translate(30 34)">
          <circle cx="0" cy="-3" r="2" />
          <circle cx="-2.6" cy="1.5" r="2" />
          <circle cx="2.6" cy="1.5" r="2" />
        </g>
        <g transform="translate(170 34)">
          <circle cx="0" cy="-3" r="2" />
          <circle cx="-2.6" cy="1.5" r="2" />
          <circle cx="2.6" cy="1.5" r="2" />
        </g>
      </g>
      {/* Clés croisées discrètes */}
      <g
        transform="translate(100 220)"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        fill="none"
        opacity="0.7"
      >
        <path d="M-8 4 L 6 -5 M2 -1 L 6 -5 L 2 -7 M-3 1 L -5 -2" />
        <path d="M8 4 L -6 -5 M-2 -1 L -6 -5 L -2 -7 M3 1 L 5 -2" />
      </g>
    </>
  );
}

export function FortDelgresDayArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const sun = `${uid}-sun`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.46" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.78" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <radialGradient id={sun} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="var(--color-jour-soleil)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-brume)" stopOpacity="0" />
          <stop offset="0.55" stopColor="var(--color-jour-brume)" stopOpacity="0.8" />
          <stop offset="1" stopColor="var(--color-vellum)" stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${sky})`} />
      {/* Soleil et nuages */}
      <circle cx="152" cy="50" r="34" fill={`url(#${sun})`} />
      <circle cx="152" cy="50" r="14" fill="var(--color-jour-soleil)" />
      <circle cx="148" cy="46" r="4" fill="var(--color-jour-soleil-pale)" opacity="0.85" />
      <g fill="var(--color-vellum)" opacity="0.75">
        <path d="M24 58 C 32 50, 46 50, 54 56 C 60 52, 72 54, 74 62 C 66 66, 32 66, 24 58 Z" />
        <path
          d="M96 30 C 102 24, 112 24, 118 29 C 124 26, 134 28, 136 34 C 128 38, 102 38, 96 30 Z"
          opacity="0.7"
        />
      </g>
      {/* Montagne et mer lointaines */}
      <path
        d="M0 160 L 26 134 L 40 142 L 58 120 L 74 136 L 90 130 L 112 148 L 140 140 L 170 150 L 200 144 V172 H0 Z"
        fill="var(--color-jour-feuille-profonde)"
        opacity="0.45"
      />
      <path
        d="M58 120 L 64 132 L 70 128 L 74 136 M0 160 C 40 154, 90 150, 130 154 C 160 156, 180 160, 200 154"
        stroke="var(--color-verdigris)"
        strokeWidth="0.8"
        fill="none"
        opacity="0.55"
      />
      <path
        d="M0 164 L 30 150 L 62 158 L 100 152 L 140 160 L 176 154 L 200 162 V176 H0 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.65"
      />
      {/* Mer */}
      <rect x="0" y="160" width="200" height="36" fill="var(--color-jour-eau)" opacity="0.85" />
      <path
        d="M0 160 H200"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.7"
        opacity="0.6"
      />
      <g stroke="var(--color-jour-eau-profonde)" strokeWidth="0.9" fill="none" opacity="0.5">
        <path d="M6 166 q 7 -2 14 0 t 14 0 t 14 0" />
        <path d="M54 172 q 8 -2 16 0 t 16 0 t 16 0" />
        <path d="M110 166 q 6 -2 12 0 t 12 0" />
        <path d="M20 178 q 10 -2 20 0 t 20 0" opacity="0.6" />
      </g>
      {/* Reflet de soleil sur la mer */}
      <g
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="1.4"
        opacity="0.75"
        strokeLinecap="round"
      >
        <path d="M146 164 H158" />
        <path d="M147 169 H157" />
        <path d="M148 174 H156" />
        <path d="M149 179 H155" />
      </g>
      {/* Colline verdoyante */}
      <path
        d="M0 196 C 18 176, 42 166, 70 158 C 100 148, 130 146, 160 154 C 178 160, 192 170, 200 178 V202 H0 Z"
        fill="var(--color-jour-feuille-profonde)"
        opacity="0.85"
      />
      <path
        d="M0 196 C 18 178, 42 168, 70 160 C 100 150, 130 148, 160 156 C 178 162, 192 172, 200 180 V196 H0 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.9"
      />
      <g fill="var(--color-ok)" opacity="0.5">
        <path d="M14 186 C 24 174, 40 172, 52 178 C 40 186, 26 190, 14 190 Z" />
        <path d="M54 164 C 62 154, 78 152, 88 158 C 76 164, 64 166, 54 168 Z" />
        <path d="M150 158 C 160 152, 174 156, 182 164 C 170 166, 158 164, 150 162 Z" />
      </g>
      {/* Fort Delgrès : remparts, bastions, drapeau */}
      <g>
        <path d="M80 150 L 88 122 H 144 L 150 150 Z" fill="var(--color-jour-terre)" />
        <path d="M120 122 H 144 L 150 150 H 126 Z" fill="var(--color-jour-ombre)" opacity="0.25" />
        <g fill="var(--color-jour-terre)">
          <rect x="88" y="116" width="6" height="6" />
          <rect x="97" y="116" width="6" height="6" />
          <rect x="106" y="116" width="6" height="6" />
          <rect x="115" y="116" width="6" height="6" />
          <rect x="124" y="116" width="6" height="6" />
          <rect x="133" y="116" width="6" height="6" />
        </g>
        <path
          d="M72 150 L 78 120 L 94 116 L 100 150 Z"
          fill="var(--color-jour-pierre-ombre)"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.8"
        />
        <path
          d="M86 120 L 94 116 L 100 150 L 90 150 Z"
          fill="var(--color-jour-ombre)"
          opacity="0.2"
        />
        <path
          d="M138 150 L 144 118 L 158 122 L 164 150 Z"
          fill="var(--color-jour-pierre-ombre)"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.8"
        />
        <g fill="var(--color-jour-pierre-ombre)">
          <rect x="76" y="114" width="5" height="6" />
          <rect x="86" y="112" width="5" height="5" />
          <rect x="144" y="114" width="5" height="5" />
          <rect x="152" y="116" width="5" height="5" />
        </g>
        {/* Porte et fenêtres de meurtrière */}
        <path
          d="M108 150 V138 Q108 134 114 134 Q120 134 120 138 V150 Z"
          fill="var(--color-jour-ombre)"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.7"
        />
        <g fill="var(--color-jour-ombre)" stroke="var(--color-brass-deep)" strokeWidth="0.5">
          <rect x="94" y="132" width="3" height="7" />
          <rect x="130" y="130" width="3" height="7" />
          <rect x="142" y="134" width="3" height="6" />
          <rect x="82" y="130" width="2.5" height="7" />
        </g>
        {/* Drapeau */}
        <path d="M114 116 V96" stroke="var(--color-jour-ombre)" strokeWidth="1.2" />
        <path d="M114 98 L 118 97 V 105 L 114 106 Z" fill="var(--color-jour-eau-profonde)" />
        <path d="M118 97 L 122 98 V 106 L 118 105 Z" fill="var(--color-jour-soleil-pale)" />
        <path d="M122 98 L 126 100 V 108 L 122 106 Z" fill="var(--color-jour-terre)" />
        {/* Canon sur le bastion gauche */}
        <g>
          <circle
            cx="78"
            cy="142"
            r="3.2"
            fill="var(--color-jour-ombre)"
            stroke="var(--color-brass)"
            strokeWidth="0.8"
          />
          <path
            d="M81 140 L 98 132 L 99 134 L 82 143 Z"
            fill="var(--color-jour-ombre)"
            stroke="var(--color-brass)"
            strokeWidth="0.7"
          />
        </g>
      </g>
      {/* Palmiers */}
      <g>
        <path
          d="M22 192 C 26 168, 18 148, 27 128"
          stroke="var(--color-jour-terre)"
          strokeWidth="2.6"
          fill="none"
        />
        <g
          fill="var(--color-jour-feuille)"
          stroke="var(--color-jour-feuille-profonde)"
          strokeWidth="0.5"
        >
          <path d="M27 128 C 14 120, 5 124, 2 135 C 10 130, 19 130, 27 132 Z" />
          <path d="M27 128 C 33 114, 46 110, 56 114 C 46 118, 36 125, 28 132 Z" opacity="0.9" />
          <path d="M27 128 C 14 128, 6 136, 4 148 C 11 140, 19 136, 27 133 Z" opacity="0.85" />
          <path d="M27 128 C 34 130, 42 138, 44 146 C 37 139, 31 135, 27 132 Z" opacity="0.85" />
        </g>
        <path
          d="M180 190 C 176 168, 184 150, 176 132"
          stroke="var(--color-jour-terre)"
          strokeWidth="2.2"
          fill="none"
        />
        <g
          fill="var(--color-jour-feuille-profonde)"
          stroke="var(--color-jour-feuille-profonde)"
          strokeWidth="0.5"
        >
          <path d="M176 132 C 164 124, 156 128, 154 138 C 161 134, 169 134, 176 135 Z" />
          <path d="M176 132 C 182 120, 193 118, 200 122 C 191 125, 183 129, 177 135 Z" />
          <path
            d="M176 132 C 184 134, 191 142, 192 150 C 186 143, 181 138, 176 135 Z"
            opacity="0.85"
          />
          <path
            d="M176 132 C 168 132, 162 138, 160 146 C 166 140, 171 137, 176 135 Z"
            opacity="0.8"
          />
        </g>
      </g>
      {/* Voile clair de la zone basse */}
      <rect x="0" y="178" width="200" height="102" fill={`url(#${fade})`} />
      {/* Ornement : feuilles tropicales aux coins, cimier de créneaux */}
      <g
        fill="var(--color-jour-feuille)"
        stroke="var(--color-jour-feuille-profonde)"
        strokeWidth="0.6"
        opacity="0.85"
      >
        <path d="M0 0 H 34 C 26 8, 18 10, 12 18 C 10 26, 4 32, 0 36 Z" />
        <path
          d="M34 0 C 26 12, 18 18, 22 30 C 30 22, 38 14, 46 8 Z"
          fill="var(--color-jour-feuille-profonde)"
        />
        <path d="M200 0 H 166 C 174 8, 182 10, 188 18 C 190 26, 196 32, 200 36 Z" />
        <path
          d="M166 0 C 174 12, 182 18, 178 30 C 170 22, 162 14, 154 8 Z"
          fill="var(--color-jour-feuille-profonde)"
        />
      </g>
      <g stroke="var(--color-brass-deep)" strokeWidth="0.9" fill="none" opacity="0.5">
        <path d="M14 12 C 22 18, 28 20, 34 30" />
        <path d="M186 12 C 178 18, 172 20, 166 30" />
      </g>
      <g fill="none">
        <rect
          x="10"
          y="10"
          width="180"
          height="260"
          rx="3"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.9"
          opacity="0.55"
        />
        <rect
          x="14"
          y="14"
          width="172"
          height="252"
          rx="2"
          stroke="var(--color-verdigris)"
          strokeWidth="0.5"
          opacity="0.4"
        />
      </g>
      {/* Frise de créneaux au sommet du cadre */}
      <path
        d="M70 18 V14 H76 V18 H82 V14 H88 V18 H94 V14 H100 V18 H106 V14 H112 V18 H118 V14 H124 V18 H130 V14 H136 V18"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.9"
        fill="none"
        opacity="0.65"
      />
    </>
  );
}

export function FortSaintLouisDayArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const bay = `${uid}-bay`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.44" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.74" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <linearGradient id={bay} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-eau)" />
          <stop offset="0.55" stopColor="var(--color-jour-eau)" />
          <stop offset="1" stopColor="var(--color-jour-eau-profonde)" />
        </linearGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-brume)" stopOpacity="0" />
          <stop offset="0.55" stopColor="var(--color-jour-brume)" stopOpacity="0.8" />
          <stop offset="1" stopColor="var(--color-vellum)" stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${sky})`} />
      {/* Nuages et oiseaux */}
      <g fill="var(--color-vellum)" opacity="0.75">
        <path d="M80 40 C 88 32, 102 32, 110 38 C 116 34, 128 36, 130 44 C 122 48, 88 48, 80 40 Z" />
        <path
          d="M20 64 C 26 58, 36 58, 42 63 C 48 60, 58 62, 60 68 C 52 72, 26 72, 20 64 Z"
          opacity="0.65"
        />
      </g>
      {/* Rose des vents en médaillon */}
      <g transform="translate(34 44)">
        <circle cx="0" cy="0" r="18" fill="var(--color-vellum)" opacity="0.65" />
        <circle
          cx="0"
          cy="0"
          r="17"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.9"
          fill="none"
          opacity="0.75"
        />
        <circle
          cx="0"
          cy="0"
          r="13"
          stroke="var(--color-verdigris)"
          strokeWidth="0.5"
          fill="none"
          opacity="0.6"
        />
        <path
          d="M0 -17 L 3 -3 L 17 0 L 3 3 L 0 17 L -3 3 L -17 0 L -3 -3 Z"
          fill="var(--color-brass)"
          opacity="0.75"
        />
        <path
          d="M-10 -10 L -2 -2 L 10 -10 L 2 -2 L 10 10 L 2 2 L -10 10 L -2 2 Z"
          fill="var(--color-jour-terre)"
          opacity="0.75"
        />
        <circle cx="0" cy="0" r="2.4" fill="var(--color-jour-soleil)" />
        <g stroke="var(--color-brass-deep)" strokeWidth="0.7" opacity="0.7">
          <path d="M0 -21 V -17 M0 17 V 21 M-21 0 H -17 M17 0 H 21" />
        </g>
      </g>
      {/* Collines tropicales et ville lointaine */}
      <path
        d="M0 156 C 24 130, 48 126, 72 142 C 92 154, 110 152, 132 140 C 154 128, 178 134, 200 148 V164 H0 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.85"
      />
      <path
        d="M0 158 C 30 146, 60 148, 96 156 C 130 162, 166 152, 200 156 V164 H0 Z"
        fill="var(--color-jour-feuille-profonde)"
        opacity="0.55"
      />
      <g fill="var(--color-jour-pierre)" stroke="var(--color-jour-terre)" strokeWidth="0.4">
        <rect x="8" y="146" width="5" height="8" />
        <rect x="14" y="142" width="4" height="12" />
        <rect x="19" y="148" width="6" height="6" />
        <rect x="26" y="144" width="5" height="10" />
      </g>
      <g fill="var(--color-jour-terre)" opacity="0.75">
        <circle cx="10" cy="150" r="0.8" />
        <circle cx="16" cy="147" r="0.7" />
        <circle cx="22" cy="151" r="0.7" />
        <circle cx="28" cy="149" r="0.8" />
      </g>
      {/* Baie */}
      <rect x="0" y="156" width="200" height="40" fill={`url(#${bay})`} />
      <path
        d="M0 156 H200"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.7"
        opacity="0.6"
      />
      <g stroke="var(--color-jour-eau-profonde)" strokeWidth="0.8" fill="none" opacity="0.45">
        <path d="M8 164 q 7 -2 14 0 t 14 0" />
        <path d="M146 162 q 8 -2 16 0 t 16 0" />
        <path d="M120 182 q 9 -2 18 0 t 18 0" />
        <path d="M14 190 q 10 -2 20 0 t 20 0" />
        <path d="M148 176 q 8 -2 16 0 t 16 0" opacity="0.6" />
      </g>
      <g stroke="var(--color-jour-soleil-pale)" strokeWidth="0.8" fill="none" opacity="0.55">
        <path d="M22 172 q 7 -2 14 0 M170 190 q 8 -2 16 0" />
      </g>
      {/* Promontoire rocheux */}
      <path
        d="M20 194 L 30 172 L 44 160 L 64 152 L 92 148 L 118 150 L 136 160 L 148 172 L 158 194 Z"
        fill="var(--color-jour-pierre-ombre)"
      />
      <path
        d="M92 148 L 118 150 L 136 160 L 148 172 L 158 194 L 104 194 Z"
        fill="var(--color-jour-ombre)"
        opacity="0.22"
      />
      <g stroke="var(--color-jour-terre)" strokeWidth="0.8" fill="none" opacity="0.55">
        <path d="M44 160 L 56 172 L 48 184" />
        <path d="M64 152 L 74 166 L 68 186" />
        <path d="M118 150 L 124 166 L 136 176" />
        <path d="M30 172 L 40 180" />
        <path d="M64 152 L 60 158 L 74 162" />
      </g>
      {/* Fort en étoile */}
      <g>
        <path
          d="M50 138 L 62 130 L 56 112 L 72 122 L 84 106 L 96 122 L 112 112 L 106 130 L 118 138 L 104 148 L 100 160 L 84 152 L 68 160 L 64 148 Z"
          fill="var(--color-jour-pierre)"
          stroke="var(--color-jour-terre)"
          strokeWidth="0.9"
        />
        <path
          d="M84 106 L 96 122 L 112 112 L 106 130 L 118 138 L 104 148 L 100 160 L 84 152 Z"
          fill="var(--color-jour-pierre-ombre)"
          opacity="0.6"
        />
        <path
          d="M62 130 L 56 112 L 72 122 L 84 106 L 96 122 L 112 112 L 106 130 L 118 138 L 104 148"
          fill="none"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.7"
          opacity="0.7"
        />
        {/* Remparts et bastions */}
        <path
          d="M64 140 H 104 V 148 M 64 148 H 100 M 70 134 V 146 M 84 130 V 146 M 98 134 V 146"
          stroke="var(--color-jour-terre)"
          strokeWidth="0.9"
          fill="none"
        />
        {/* Bâtiments intérieurs et toits de terre cuite */}
        <rect x="72" y="136" width="10" height="9" fill="var(--color-vellum)" />
        <path d="M70 136 L 77 131 L 84 136 Z" fill="var(--color-jour-terre)" />
        <rect x="86" y="138" width="9" height="7" fill="var(--color-jour-pierre)" />
        <path d="M85 138 L 91 134 L 97 138 Z" fill="var(--color-jour-terre)" />
        <rect x="76" y="139" width="2" height="3" fill="var(--color-jour-ombre)" />
        <rect x="90" y="140" width="2" height="3" fill="var(--color-jour-ombre)" />
        {/* Mât et pavillon */}
        <path d="M90 134 V 114" stroke="var(--color-jour-ombre)" strokeWidth="0.9" />
        <path
          d="M90 116 L 100 118 L 90 122 Z"
          fill="var(--color-jour-terre)"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.4"
        />
        {/* Meurtrières */}
        <g fill="var(--color-jour-ombre)" opacity="0.7">
          <rect x="60" y="128" width="2" height="4" />
          <rect x="108" y="130" width="2" height="4" />
          <rect x="68" y="154" width="2" height="4" />
          <rect x="98" y="154" width="2" height="4" />
        </g>
      </g>
      {/* Voiliers dans la baie */}
      <g>
        <path
          d="M164 174 Q 172 178 182 174 L 180 178 Q 172 181 166 178 Z"
          fill="var(--color-jour-terre)"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.5"
        />
        <path d="M173 174 V 148" stroke="var(--color-jour-ombre)" strokeWidth="1" />
        <path
          d="M174 150 Q 184 158 181 172 L 174 172 Z"
          fill="var(--color-vellum)"
          opacity="0.95"
        />
        <path
          d="M172 154 L 164 172 L 172 172 Z"
          fill="var(--color-jour-soleil-pale)"
          opacity="0.9"
        />
        <path
          d="M166 180 q 5 -1.5 10 0 M160 184 q 6 -1.5 12 0"
          stroke="var(--color-vellum)"
          strokeWidth="0.7"
          fill="none"
          opacity="0.7"
        />
        {/* Petite barque lointaine */}
        <path d="M150 160 L 158 160 L 156 162 L 151 162 Z" fill="var(--color-jour-terre)" />
        <path d="M154 160 V 152 L 159 158 Z" fill="var(--color-jour-soleil-pale)" opacity="0.9" />
      </g>
      {/* Oiseaux */}
      <g stroke="var(--color-jour-ombre)" strokeWidth="0.8" fill="none" opacity="0.45">
        <path d="M136 74 q 3 -3 6 0 q 3 -3 6 0" />
        <path d="M112 86 q 2.5 -2.5 5 0 q 2.5 -2.5 5 0" />
      </g>
      {/* Voile clair de la zone basse */}
      <rect x="0" y="178" width="200" height="102" fill={`url(#${fade})`} />
      {/* Ornement : cadre étoilé, diamants et tropique */}
      <g fill="none">
        <rect
          x="10"
          y="10"
          width="180"
          height="260"
          rx="10"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.9"
          opacity="0.55"
        />
        <rect
          x="14"
          y="14"
          width="172"
          height="252"
          rx="7"
          stroke="var(--color-verdigris)"
          strokeWidth="0.5"
          opacity="0.4"
        />
        <path
          d="M20 212 Q 100 202 180 212"
          stroke="var(--color-jour-terre)"
          strokeWidth="0.7"
          strokeDasharray="2 4"
          opacity="0.6"
        />
      </g>
      {/* Étoiles d'angle devenues rosaces de jour */}
      <g fill="var(--color-jour-terre)" opacity="0.75">
        <path d="M180 24 l 2 5 l 5 2 l -5 2 l -2 5 l -2 -5 l -5 -2 l 5 -2 Z" />
        <path
          d="M20 24 l 1.6 4 l 4 1.6 l -4 1.6 l -1.6 4 l -1.6 -4 l -4 -1.6 l 4 -1.6 Z"
          opacity="0.7"
        />
        <path
          d="M180 244 l 1.6 4 l 4 1.6 l -4 1.6 l -1.6 4 l -1.6 -4 l -4 -1.6 l 4 -1.6 Z"
          opacity="0.55"
        />
        <path
          d="M20 244 l 1.6 4 l 4 1.6 l -4 1.6 l -1.6 4 l -1.6 -4 l -4 -1.6 l 4 -1.6 Z"
          opacity="0.55"
        />
      </g>
      {/* Diamants de bordure */}
      <g fill="var(--color-brass-deep)" opacity="0.6">
        <path d="M100 13 l 3 3 l -3 3 l -3 -3 Z" />
        <path d="M150 13 l 2 2 l -2 2 l -2 -2 Z" opacity="0.65" />
        <path d="M50 13 l 2 2 l -2 2 l -2 -2 Z" opacity="0.65" />
      </g>
    </>
  );
}

export function IlesDuSalutDayArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const sea = `${uid}-sea`;
  const sun = `${uid}-sun`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.46" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.78" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <linearGradient id={sea} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-eau)" />
          <stop offset="0.5" stopColor="var(--color-jour-eau)" />
          <stop offset="1" stopColor="var(--color-jour-eau-profonde)" />
        </linearGradient>
        <radialGradient id={sun} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-jour-soleil-pale)" stopOpacity="0.9" />
          <stop offset="0.55" stopColor="var(--color-jour-soleil)" stopOpacity="0.35" />
          <stop offset="1" stopColor="var(--color-jour-soleil)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-brume)" stopOpacity="0" />
          <stop offset="0.55" stopColor="var(--color-jour-brume)" stopOpacity="0.8" />
          <stop offset="1" stopColor="var(--color-vellum)" stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${sky})`} />
      {/* Soleil et nuages clairs */}
      <circle cx="150" cy="44" r="34" fill={`url(#${sun})`} />
      <circle cx="150" cy="44" r="14" fill="var(--color-jour-soleil)" />
      <circle cx="146" cy="40" r="4" fill="var(--color-jour-soleil-pale)" opacity="0.85" />
      <g fill="var(--color-vellum)" opacity="0.75">
        <path d="M18 82 C 26 74, 40 74, 48 80 C 54 76, 66 78, 68 86 C 60 90, 26 90, 18 82 Z" />
        <path
          d="M108 70 C 114 64, 124 64, 130 69 C 136 66, 146 68, 148 74 C 140 78, 114 78, 108 70 Z"
          opacity="0.7"
        />
      </g>
      <g stroke="var(--color-brass-pale)" strokeWidth="0.7" fill="none" opacity="0.5">
        <path d="M64 100 q 4 -3 8 0 q 4 -3 8 0" />
        <path d="M30 104 q 3 -2.5 6 0 q 3 -2.5 6 0" />
      </g>
      {/* Mer agitée */}
      <rect x="0" y="142" width="200" height="60" fill={`url(#${sea})`} />
      <path
        d="M0 142 H200"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.7"
        opacity="0.6"
      />
      <g stroke="var(--color-jour-eau-profonde)" strokeWidth="1" fill="none" opacity="0.5">
        <path d="M0 152 q 8 -3 16 0 t 16 0 t 16 0 t 16 0" />
        <path d="M96 156 q 9 -3 18 0 t 18 0 t 18 0" />
        <path d="M24 168 q 10 -3 20 0 t 20 0 t 20 0" />
        <path d="M120 174 q 9 -3 18 0 t 18 0 t 18 0" />
        <path d="M8 184 q 12 -3 24 0 t 24 0 t 24 0" />
      </g>
      <g stroke="var(--color-jour-soleil-pale)" strokeWidth="0.9" fill="none" opacity="0.55">
        <path d="M12 148 q 6 -3 12 0 M58 150 q 6 -3 12 0 M132 150 q 6 -3 12 0" />
        <path d="M84 164 q 7 -3 14 0 M152 166 q 7 -3 14 0 M40 176 q 8 -3 16 0" />
      </g>
      {/* Reflet de soleil sur l'eau */}
      <g
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="1.6"
        opacity="0.8"
        strokeLinecap="round"
      >
        <path d="M144 146 H 156" />
        <path d="M145 152 H 155" />
        <path d="M146 158 H 154" />
        <path d="M147 164 H 153" />
        <path d="M148 170 H 152" />
      </g>
      {/* Île du Diable (au loin à gauche) */}
      <path d="M8 156 C 14 148, 24 146, 32 152 L 34 156 Z" fill="var(--color-jour-terre)" />
      <path
        d="M14 151 C 18 148, 24 148, 28 151"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.7"
        fill="none"
        opacity="0.6"
      />
      {/* Île Royale (au centre-gauche) : rochers, verdure, bagne */}
      <path
        d="M36 160 C 40 150, 50 144, 64 140 L 96 136 L 128 140 C 144 144, 152 150, 156 160 Z"
        fill="var(--color-jour-terre)"
      />
      <path
        d="M36 160 C 40 150, 50 144, 64 140 L 96 136 L 128 140 C 144 144, 152 150, 156 160 L 148 160 C 142 152, 132 148, 120 146 L 96 142 L 66 146 C 54 150, 46 154, 42 160 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.85"
      />
      <g stroke="var(--color-jour-ombre)" strokeWidth="0.7" fill="none" opacity="0.4">
        <path d="M52 146 L 60 154 L 54 158" />
        <path d="M128 142 L 136 150 L 132 156" />
      </g>
      {/* Bâtiments de l'ancien bagne */}
      <g>
        <rect x="58" y="134" width="30" height="9" fill="var(--color-vellum)" />
        <path d="M57 134 L 73 129 L 89 134 Z" fill="var(--color-jour-terre)" />
        <rect x="92" y="132" width="26" height="10" fill="var(--color-jour-pierre)" />
        <path d="M91 132 L 105 127 L 119 132 Z" fill="var(--color-jour-terre)" />
        <rect x="120" y="132" width="9" height="12" fill="var(--color-jour-pierre)" />
        <path d="M119 132 L 124.5 126 L 130 132 Z" fill="var(--color-jour-terre)" />
        <g fill="var(--color-jour-ombre)" opacity="0.65">
          <rect x="62" y="137" width="2.4" height="3.5" />
          <rect x="68" y="137" width="2.4" height="3.5" />
          <rect x="74" y="137" width="2.4" height="3.5" />
          <rect x="80" y="137" width="2.4" height="3.5" />
          <rect x="96" y="135" width="2.4" height="3.5" />
          <rect x="103" y="135" width="2.4" height="3.5" />
          <rect x="110" y="135" width="2.4" height="3.5" />
          <rect x="123" y="136" width="2.4" height="4" />
        </g>
        {/* Mât et pavillon sur le bâtiment central */}
        <path d="M124.5 126 V 116" stroke="var(--color-jour-ombre)" strokeWidth="0.9" />
        <path
          d="M124.5 118 L 131 120 L 124.5 123 Z"
          fill="var(--color-jour-terre)"
          opacity="0.85"
        />
      </g>
      {/* Palmiers de l'île Royale */}
      <g>
        <path
          d="M48 150 C 46 138, 50 128, 46 116"
          stroke="var(--color-jour-terre)"
          strokeWidth="1.8"
          fill="none"
        />
        <g
          fill="var(--color-jour-feuille)"
          stroke="var(--color-jour-feuille-profonde)"
          strokeWidth="0.4"
        >
          <path d="M46 116 C 38 112, 34 114, 32 120 C 37 117, 42 117, 46 119 Z" />
          <path d="M46 116 C 50 108, 58 108, 63 112 C 57 113, 51 116, 46 119 Z" />
          <path d="M46 116 C 42 110, 42 104, 46 100 C 47 106, 48 111, 46 119 Z" opacity="0.8" />
        </g>
        <path
          d="M140 152 C 142 140, 138 128, 144 118"
          stroke="var(--color-jour-terre)"
          strokeWidth="1.8"
          fill="none"
        />
        <g
          fill="var(--color-jour-feuille-profonde)"
          stroke="var(--color-jour-feuille-profonde)"
          strokeWidth="0.4"
        >
          <path d="M144 118 C 136 114, 131 117, 129 123 C 134 120, 139 120, 144 121 Z" />
          <path d="M144 118 C 148 110, 156 109, 162 113 C 155 114, 149 117, 144 121 Z" />
          <path
            d="M144 118 C 151 118, 156 122, 158 128 C 152 124, 147 122, 144 121 Z"
            opacity="0.8"
          />
        </g>
      </g>
      {/* Île Saint-Joseph (à droite) */}
      <path
        d="M154 160 C 160 148, 172 142, 182 144 C 190 146, 196 152, 200 160 Z"
        fill="var(--color-jour-terre)"
      />
      <path
        d="M166 148 C 172 144, 180 144, 188 148 C 192 150, 196 154, 198 158 L 192 158 C 188 152, 180 150, 170 150 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.8"
      />
      <g stroke="var(--color-jour-terre)" strokeWidth="1.4" fill="none">
        <path d="M174 150 C 172 142, 176 136, 172 130" />
        <path d="M186 150 C 188 142, 184 136, 188 128" />
      </g>
      <g fill="var(--color-jour-feuille-profonde)" opacity="0.9">
        <path d="M172 130 C 166 127, 163 129, 162 133 C 166 131, 169 130, 172 132 Z" />
        <path d="M172 130 C 176 125, 181 125, 184 128 C 180 128, 176 130, 172 132 Z" />
        <path d="M188 128 C 182 125, 179 128, 178 132 C 182 130, 185 129, 188 130 Z" />
        <path d="M188 128 C 192 124, 197 124, 199 127 C 195 127, 191 129, 188 130 Z" />
      </g>
      {/* Voile clair de la zone basse */}
      <rect x="0" y="176" width="200" height="104" fill={`url(#${fade})`} />
      <g stroke="var(--color-jour-eau)" strokeWidth="0.8" fill="none" opacity="0.45">
        <path d="M16 206 q 9 -2 18 0 t 18 0 t 18 0" />
        <path d="M120 218 q 9 -2 18 0 t 18 0" />
      </g>
      {/* Ornement : frise de vagues, palmes et chaînes latérales */}
      <g stroke="var(--color-verdigris)" strokeWidth="0.9" fill="none" opacity="0.6">
        <path d="M44 20 q 4 -6 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0" />
        <path
          d="M52 25 q 4 -5 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0 t 8 0"
          opacity="0.55"
        />
      </g>
      <g
        fill="var(--color-jour-feuille)"
        stroke="var(--color-jour-feuille-profonde)"
        strokeWidth="0.5"
        opacity="0.9"
      >
        <path d="M0 0 H 28 C 22 8, 14 10, 8 16 C 6 22, 3 26, 0 30 Z" />
        <path
          d="M28 0 C 22 10, 16 16, 18 26 C 24 20, 30 12, 38 6 Z"
          fill="var(--color-jour-feuille-profonde)"
        />
        <path d="M200 0 H 172 C 178 8, 186 10, 192 16 C 194 22, 197 26, 200 30 Z" />
        <path
          d="M172 0 C 178 10, 184 16, 182 26 C 176 20, 170 12, 162 6 Z"
          fill="var(--color-jour-feuille-profonde)"
        />
      </g>
      {/* Chaînes stylisées discrètes sur les bords */}
      <g stroke="var(--color-brass-deep)" strokeWidth="0.8" fill="none" opacity="0.5">
        <g>
          <ellipse cx="8" cy="44" rx="2.4" ry="3.8" />
          <ellipse cx="8" cy="52" rx="2.4" ry="3.8" />
          <ellipse cx="8" cy="60" rx="2.4" ry="3.8" />
          <ellipse cx="8" cy="68" rx="2.4" ry="3.8" />
          <ellipse cx="8" cy="76" rx="2.4" ry="3.8" />
          <ellipse cx="8" cy="84" rx="2.4" ry="3.8" />
          <ellipse cx="8" cy="92" rx="2.4" ry="3.8" />
          <ellipse cx="8" cy="100" rx="2.4" ry="3.8" />
          <ellipse cx="8" cy="108" rx="2.4" ry="3.8" />
          <ellipse cx="8" cy="116" rx="2.4" ry="3.8" />
        </g>
        <g>
          <ellipse cx="192" cy="44" rx="2.4" ry="3.8" />
          <ellipse cx="192" cy="52" rx="2.4" ry="3.8" />
          <ellipse cx="192" cy="60" rx="2.4" ry="3.8" />
          <ellipse cx="192" cy="68" rx="2.4" ry="3.8" />
          <ellipse cx="192" cy="76" rx="2.4" ry="3.8" />
          <ellipse cx="192" cy="84" rx="2.4" ry="3.8" />
          <ellipse cx="192" cy="92" rx="2.4" ry="3.8" />
          <ellipse cx="192" cy="100" rx="2.4" ry="3.8" />
          <ellipse cx="192" cy="108" rx="2.4" ry="3.8" />
          <ellipse cx="192" cy="116" rx="2.4" ry="3.8" />
        </g>
      </g>
      <g fill="none">
        <rect
          x="12"
          y="14"
          width="176"
          height="252"
          rx="4"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.8"
          opacity="0.5"
        />
        <rect
          x="16"
          y="18"
          width="168"
          height="244"
          rx="3"
          stroke="var(--color-verdigris)"
          strokeWidth="0.5"
          opacity="0.35"
        />
      </g>
    </>
  );
}

export function PitonFournaiseDayArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const glow = `${uid}-glow`;
  const slope = `${uid}-slope`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.42" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.72" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <radialGradient id={glow} cx="0.5" cy="0.5" r="0.5">
          <stop offset="0" stopColor="var(--color-warn)" stopOpacity="0.55" />
          <stop offset="0.5" stopColor="var(--color-jour-soleil)" stopOpacity="0.3" />
          <stop offset="1" stopColor="var(--color-oxide)" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={slope} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ombre)" />
          <stop offset="0.5" stopColor="var(--color-jour-terre)" />
          <stop offset="1" stopColor="var(--color-jour-pierre-ombre)" />
        </linearGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-brume)" stopOpacity="0" />
          <stop offset="0.55" stopColor="var(--color-jour-brume)" stopOpacity="0.8" />
          <stop offset="1" stopColor="var(--color-vellum)" stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${sky})`} />
      {/* Soleil et nuages */}
      <circle cx="156" cy="36" r="30" fill="var(--color-jour-soleil)" opacity="0.16" />
      <circle cx="156" cy="36" r="11" fill="var(--color-jour-soleil)" />
      <circle cx="153" cy="33" r="3.5" fill="var(--color-jour-soleil-pale)" opacity="0.85" />
      <g fill="var(--color-vellum)" opacity="0.75">
        <path d="M24 46 C 32 38, 46 38, 54 44 C 60 40, 72 42, 74 50 C 66 54, 32 54, 24 46 Z" />
        <path
          d="M92 56 C 98 50, 108 50, 114 55 C 120 52, 130 54, 132 60 C 124 64, 98 64, 92 56 Z"
          opacity="0.65"
        />
      </g>
      {/* Mer au lointain */}
      <rect x="0" y="160" width="200" height="22" fill="var(--color-jour-eau)" opacity="0.8" />
      <path
        d="M0 160 H200"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.7"
        opacity="0.6"
      />
      <g stroke="var(--color-jour-eau-profonde)" strokeWidth="0.8" fill="none" opacity="0.5">
        <path d="M4 166 q 7 -2 14 0 t 14 0" />
        <path d="M156 168 q 7 -2 14 0 t 14 0" />
        <path d="M6 173 q 8 -2 16 0" opacity="0.6" />
      </g>
      {/* Panache de fumée clair */}
      <g>
        <path
          d="M104 102 C 96 90, 102 80, 86 72 C 78 64, 82 52, 68 46 C 58 38, 64 28, 52 22 C 68 22, 78 34, 80 44 C 94 50, 96 62, 104 68 C 118 76, 112 90, 114 102 Z"
          fill="var(--color-vellum)"
          opacity="0.65"
        />
        <path
          d="M110 100 C 116 88, 112 78, 124 70 C 132 64, 128 54, 140 48 C 134 58, 138 68, 128 76 C 118 84, 122 92, 116 102 Z"
          fill="var(--color-jour-brume)"
          opacity="0.8"
        />
        <path
          d="M60 28 C 50 26, 46 18, 53 13 C 60 9, 66 16, 59 21 C 55 24, 52 20, 54 17"
          stroke="var(--color-jour-ombre)"
          strokeWidth="0.8"
          fill="none"
          opacity="0.35"
        />
        <g fill="var(--color-vellum)" opacity="0.6">
          <circle cx="76" cy="40" r="7" />
          <circle cx="88" cy="58" r="8" />
          <circle cx="104" cy="76" r="7" />
          <circle cx="122" cy="66" r="6" />
          <circle cx="66" cy="30" r="4.5" />
        </g>
      </g>
      {/* Halos de lave */}
      <ellipse cx="106" cy="116" rx="52" ry="28" fill={`url(#${glow})`} opacity="0.8" />
      {/* Volcan bouclier */}
      <path
        d="M-8 174 C 20 164, 48 152, 72 124 C 82 112, 92 106, 100 108 L 104 112 L 112 108 C 120 106, 130 114, 140 128 C 160 150, 180 164, 208 174 V202 H-8 Z"
        fill={`url(#${slope})`}
      />
      <path
        d="M104 112 C 116 122, 132 128, 140 128 C 160 150, 180 164, 208 174 V202 H104 Z"
        fill="var(--color-jour-ombre)"
        opacity="0.28"
      />
      {/* Pentes : rainures vertes et reflets orangés */}
      <path
        d="M-8 174 C 18 166, 40 154, 62 132 C 52 146, 28 162, 8 174 Z"
        fill="var(--color-jour-feuille-profonde)"
        opacity="0.55"
      />
      <path
        d="M140 128 C 152 142, 168 154, 190 166 C 172 166, 152 154, 136 138 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.5"
      />
      <g stroke="var(--color-jour-feuille-profonde)" strokeWidth="0.8" fill="none" opacity="0.55">
        <path d="M78 128 C 62 140, 46 152, 24 164" />
        <path d="M84 120 C 68 134, 48 146, 30 156" opacity="0.7" />
        <path d="M134 134 C 152 146, 170 156, 190 166" />
        <path d="M126 126 C 144 138, 162 148, 180 156" opacity="0.7" />
      </g>
      <g stroke="var(--color-jour-pierre)" strokeWidth="0.8" fill="none" opacity="0.45">
        <path d="M72 124 C 56 138, 36 150, 12 162" />
        <path d="M140 128 C 156 142, 176 154, 198 164" opacity="0.6" />
        <path d="M98 140 C 92 150, 86 158, 76 168" />
      </g>
      {/* Cratère et lac de lave */}
      <path d="M94 108 Q 106 116 118 107 Q 110 103 102 104 Z" fill="var(--color-jour-ombre)" />
      <ellipse cx="106" cy="109" rx="9" ry="2.5" fill="var(--color-jour-soleil)" />
      <ellipse
        cx="106"
        cy="109"
        rx="5"
        ry="1.4"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.95"
      />
      <ellipse cx="106" cy="114" rx="20" ry="10" fill="var(--color-warn)" opacity="0.28" />
      {/* Coulées de lave */}
      <g>
        {/* Coulée centrale */}
        <path
          d="M100 111 C 96 122, 86 128, 90 136 C 94 146, 84 152, 80 164 C 78 170, 72 174, 68 180 L 74 180 C 82 170, 92 162, 98 150 C 102 140, 102 130, 106 120 Z"
          fill="var(--color-danger)"
        />
        <path
          d="M102 112 C 98 122, 92 130, 94 138 C 96 146, 88 154, 84 166 L 87 167 C 92 156, 100 148, 100 138 C 102 130, 104 122, 106 114 Z"
          fill="var(--color-warn)"
        />
        <path
          d="M103 114 C 100 124, 95 132, 96 140 C 97 150, 88 160, 84 172"
          stroke="var(--color-medal-or)"
          strokeWidth="1.2"
          fill="none"
          opacity="0.95"
        />
        {/* Coulée de droite */}
        <path
          d="M110 112 C 116 124, 128 130, 126 142 C 124 152, 138 160, 144 174 L 139 175 C 132 162, 118 154, 120 142 C 121 132, 110 124, 107 114 Z"
          fill="var(--color-danger)"
        />
        <path
          d="M112 116 C 116 126, 124 130, 122 142 C 121 150, 132 158, 138 168 L 135 169 C 128 158, 117 152, 118 142 C 119 132, 114 122, 109 116 Z"
          fill="var(--color-warn)"
        />
        <path
          d="M113 118 C 116 126, 121 132, 120 142 C 119 150, 130 158, 134 166"
          stroke="var(--color-medal-or)"
          strokeWidth="1"
          fill="none"
          opacity="0.9"
        />
        {/* Coulée de gauche */}
        <path
          d="M96 113 C 86 120, 74 128, 68 140 C 64 150, 55 156, 50 168 L 54 168 C 60 158, 68 152, 72 140 C 78 130, 88 124, 98 116 Z"
          fill="var(--color-oxide)"
        />
        <path
          d="M95 115 C 86 122, 77 130, 72 140 C 68 150, 60 156, 55 164"
          stroke="var(--color-warn)"
          strokeWidth="1"
          fill="none"
          opacity="0.85"
        />
        {/* Rameaux et braises */}
        <g stroke="var(--color-jour-soleil)" strokeWidth="0.8" fill="none" opacity="0.8">
          <path d="M92 148 C 86 154, 78 154, 72 162" />
          <path d="M126 150 C 132 154, 136 160, 136 164" />
        </g>
        <g fill="var(--color-jour-soleil)" opacity="0.85">
          <circle cx="80" cy="176" r="1.1" />
          <circle cx="144" cy="176" r="1" />
          <circle cx="100" cy="170" r="0.9" />
          <circle cx="64" cy="160" r="0.9" />
        </g>
      </g>
      {/* Pentes vertes et dorées au premier plan */}
      <path
        d="M0 188 C 30 176, 60 174, 92 180 C 130 188, 164 182, 200 190 V202 H0 Z"
        fill="var(--color-jour-feuille-profonde)"
        opacity="0.85"
      />
      {/* Voile clair de la zone basse */}
      <rect x="0" y="178" width="200" height="102" fill={`url(#${fade})`} />
      {/* Ornement : cadre fissuré et braises */}
      <g fill="none">
        <rect
          x="10"
          y="10"
          width="180"
          height="260"
          rx="2"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.9"
          opacity="0.55"
        />
        <rect
          x="14"
          y="14"
          width="172"
          height="252"
          rx="1"
          stroke="var(--color-jour-terre)"
          strokeWidth="0.5"
          opacity="0.45"
        />
        <g stroke="var(--color-jour-terre)" strokeWidth="1" opacity="0.65" strokeLinejoin="round">
          <path d="M12 44 L 22 36 L 18 30 L 30 24 L 26 16 L 40 12" />
          <path d="M188 44 L 178 36 L 182 30 L 170 24 L 174 16 L 160 12" />
          <path d="M12 240 L 18 232 L 14 226 L 20 218" opacity="0.5" />
          <path d="M188 240 L 182 232 L 186 226 L 180 218" opacity="0.5" />
        </g>
        <g stroke="var(--color-oxide)" strokeWidth="0.8" opacity="0.5">
          <path d="M24 48 L 34 52 L 30 58" />
          <path d="M176 48 L 166 52 L 170 58" />
        </g>
      </g>
      {/* Spirale de fumée au coin supérieur */}
      <path
        d="M184 22 C 190 32, 186 42, 178 40 C 172 38, 174 30, 180 30 C 184 30, 184 35, 181 35"
        stroke="var(--color-brass-deep)"
        strokeWidth="0.8"
        fill="none"
        opacity="0.45"
      />
      <g fill="var(--color-jour-terre)" opacity="0.6">
        <circle cx="52" cy="90" r="0.9" />
        <circle cx="42" cy="110" r="0.7" />
        <circle cx="158" cy="96" r="0.8" />
        <circle cx="150" cy="116" r="0.6" />
      </g>
    </>
  );
}

export function IlotMbouziDayArt() {
  const uid = useId().replace(/:/g, '');
  const sky = `${uid}-sky`;
  const lagoon = `${uid}-lagoon`;
  const fade = `${uid}-fade`;
  return (
    <>
      <defs>
        <linearGradient id={sky} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-ciel-haut)" />
          <stop offset="0.42" stopColor="var(--color-jour-ciel)" />
          <stop offset="0.7" stopColor="var(--color-jour-horizon)" />
          <stop offset="1" stopColor="var(--color-jour-brume)" />
        </linearGradient>
        <linearGradient id={lagoon} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-eau)" />
          <stop offset="0.45" stopColor="var(--color-jour-eau)" />
          <stop offset="1" stopColor="var(--color-jour-eau-profonde)" />
        </linearGradient>
        <linearGradient id={fade} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="var(--color-jour-brume)" stopOpacity="0" />
          <stop offset="0.55" stopColor="var(--color-jour-brume)" stopOpacity="0.8" />
          <stop offset="1" stopColor="var(--color-vellum)" stopOpacity="0.96" />
        </linearGradient>
      </defs>
      <rect width="200" height="280" fill={`url(#${sky})`} />
      {/* Soleil et nuages */}
      <circle cx="156" cy="38" r="30" fill="var(--color-jour-soleil)" opacity="0.16" />
      <circle cx="156" cy="38" r="13" fill="var(--color-jour-soleil)" />
      <circle cx="152" cy="34" r="4" fill="var(--color-jour-soleil-pale)" opacity="0.85" />
      <g fill="var(--color-vellum)" opacity="0.75">
        <path d="M22 58 C 30 50, 44 50, 52 56 C 58 52, 70 54, 72 62 C 64 66, 30 66, 22 58 Z" />
        <path
          d="M94 32 C 100 26, 110 26, 116 31 C 122 28, 132 30, 134 36 C 126 40, 100 40, 94 32 Z"
          opacity="0.65"
        />
      </g>
      {/* Oiseaux */}
      <g stroke="var(--color-jour-ombre)" strokeWidth="0.9" fill="none" opacity="0.45">
        <path d="M46 76 q 3.5 -3 7 0 q 3.5 -3 7 0" />
        <path d="M68 62 q 3 -2.5 6 0 q 3 -2.5 6 0" />
        <path d="M104 82 q 2.5 -2 5 0 q 2.5 -2 5 0" />
      </g>
      {/* Terres lointaines */}
      <path
        d="M0 126 C 24 118, 44 120, 64 126 L 200 126 V132 H0 Z"
        fill="var(--color-jour-feuille)"
        opacity="0.75"
      />
      <path
        d="M0 126 C 18 122, 34 122, 50 126 M156 126 C 170 122, 186 122, 200 125"
        stroke="var(--color-jour-feuille-profonde)"
        strokeWidth="0.8"
        fill="none"
        opacity="0.55"
      />
      {/* Lagon */}
      <rect x="0" y="128" width="200" height="80" fill={`url(#${lagoon})`} />
      <path
        d="M0 128 H200"
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="0.7"
        opacity="0.6"
      />
      {/* Bancs de sable clairs et récif */}
      <ellipse
        cx="102"
        cy="140"
        rx="62"
        ry="9"
        fill="var(--color-jour-soleil-pale)"
        opacity="0.6"
      />
      <path
        d="M16 152 C 42 168, 124 170, 180 148 C 166 176, 54 180, 16 164 Z"
        fill="var(--color-vellum)"
        opacity="0.4"
      />
      <g stroke="var(--color-jour-soleil-pale)" strokeWidth="0.9" fill="none" opacity="0.65">
        <path d="M150 146 q 6 -3 12 0 M162 152 q 5 -3 10 0" />
        <path d="M22 154 q 6 -3 12 0 M34 160 q 5 -3 10 0" />
        <path d="M128 168 q 8 -3 16 0" opacity="0.7" />
      </g>
      <g stroke="var(--color-jour-eau-profonde)" strokeWidth="0.9" fill="none" opacity="0.45">
        <path d="M8 144 q 8 -2 16 0 t 16 0" />
        <path d="M152 162 q 8 -2 16 0 t 16 0" />
        <path d="M30 174 q 10 -2 20 0 t 20 0" />
      </g>
      {/* Reflets de soleil */}
      <g
        stroke="var(--color-jour-soleil-pale)"
        strokeWidth="1.3"
        opacity="0.75"
        strokeLinecap="round"
      >
        <path d="M140 132 H 160" />
        <path d="M142 137 H 158" />
        <path d="M144 142 H 156" />
      </g>
      {/* Îlot luxuriant : sable, végétation, palmiers */}
      <g>
        {/* Plage ivoire */}
        <path
          d="M38 136 C 52 128, 72 130, 88 132 C 106 128, 130 128, 158 136 C 140 142, 70 142, 38 136 Z"
          fill="var(--color-jour-pierre)"
        />
        <path
          d="M38 136 C 52 133, 70 134, 86 135 C 104 132, 124 132, 146 136 C 124 139, 62 140, 38 136 Z"
          fill="var(--color-vellum)"
          opacity="0.9"
        />
        {/* Masse verte */}
        <path
          d="M44 134 C 52 116, 74 104, 96 104 C 120 104, 140 116, 152 134 C 128 139, 74 139, 44 134 Z"
          fill="var(--color-jour-feuille)"
        />
        {/* Feuillages superposés */}
        <g opacity="0.95">
          <circle cx="64" cy="122" r="9" fill="var(--color-jour-feuille)" />
          <circle cx="82" cy="114" r="11" fill="var(--color-jour-feuille-profonde)" />
          <circle cx="102" cy="112" r="12" fill="var(--color-jour-feuille)" />
          <circle cx="122" cy="118" r="10" fill="var(--color-ok)" opacity="0.9" />
          <circle cx="136" cy="126" r="8" fill="var(--color-jour-feuille-profonde)" opacity="0.7" />
          <circle cx="92" cy="124" r="8" fill="var(--color-jour-feuille-profonde)" opacity="0.5" />
        </g>
        <g stroke="var(--color-jour-feuille-profonde)" strokeWidth="0.6" fill="none" opacity="0.55">
          <path d="M56 120 q 4 -4 8 0 M74 110 q 5 -5 10 0 M96 108 q 5 -5 10 0 M118 114 q 4 -4 8 0" />
        </g>
        {/* Mangrove au bord gauche */}
        <g stroke="var(--color-jour-terre)" strokeWidth="0.9" fill="none">
          <path d="M42 134 C 40 128, 44 124, 40 118" />
          <path d="M46 134 C 46 128, 50 124, 48 118" />
          <path d="M50 135 C 52 130, 56 130, 60 132" />
        </g>
        <g fill="var(--color-jour-feuille-profonde)" opacity="0.9">
          <ellipse cx="40" cy="118" rx="6" ry="4" />
          <ellipse cx="49" cy="118" rx="5" ry="3.5" />
        </g>
        {/* Palmiers */}
        <g>
          <path
            d="M60 134 C 58 120, 62 108, 56 96"
            stroke="var(--color-jour-terre)"
            strokeWidth="2"
            fill="none"
          />
          <g
            fill="var(--color-jour-feuille)"
            stroke="var(--color-jour-feuille-profonde)"
            strokeWidth="0.4"
          >
            <path d="M56 96 C 48 92, 42 95, 40 101 C 46 98, 51 98, 56 99 Z" />
            <path d="M56 96 C 60 88, 69 87, 74 91 C 67 92, 61 95, 56 99 Z" />
            <path d="M56 96 C 62 96, 67 100, 69 106 C 63 102, 59 100, 56 99 Z" opacity="0.85" />
            <path d="M56 96 C 50 92, 50 86, 54 82 C 55 88, 56 92, 56 99 Z" opacity="0.8" />
          </g>
          <path
            d="M118 134 C 120 122, 114 110, 120 98"
            stroke="var(--color-jour-terre)"
            strokeWidth="2"
            fill="none"
          />
          <g
            fill="var(--color-jour-feuille-profonde)"
            stroke="var(--color-jour-feuille-profonde)"
            strokeWidth="0.4"
          >
            <path d="M120 98 C 112 94, 107 97, 105 103 C 110 100, 116 100, 120 101 Z" />
            <path d="M120 98 C 124 90, 133 89, 138 93 C 131 94, 125 97, 120 101 Z" />
            <path
              d="M120 98 C 128 99, 132 104, 133 110 C 128 105, 123 102, 120 101 Z"
              opacity="0.8"
            />
          </g>
        </g>
      </g>
      {/* Tortue de mer dans le lagon */}
      <g transform="translate(56 168)">
        <ellipse
          cx="0"
          cy="0"
          rx="17"
          ry="10"
          stroke="var(--color-vellum)"
          strokeWidth="0.7"
          fill="none"
          opacity="0.55"
        />
        <path
          d="M-11 1 C -9 -7, 7 -8, 11 -1 C 8 6, -7 7, -11 1 Z"
          fill="var(--color-jour-terre)"
          stroke="var(--color-jour-soleil-pale)"
          strokeWidth="0.7"
        />
        <g stroke="var(--color-jour-soleil-pale)" strokeWidth="0.6" fill="none" opacity="0.85">
          <path d="M-5 -3 L 0 -5 L 5 -3 L 6 1 L 0 3 L -6 1 Z" />
          <path d="M0 3 V 7 M0 -5 V -8" />
        </g>
        <circle
          cx="14"
          cy="-1"
          r="4"
          fill="var(--color-jour-terre)"
          stroke="var(--color-jour-soleil-pale)"
          strokeWidth="0.6"
        />
        <circle cx="15.5" cy="-2" r="0.8" fill="var(--color-jour-ombre)" />
        <path
          d="M-8 6 C -12 12, -18 13, -20 10 C -16 8, -12 6, -10 3 Z"
          fill="var(--color-jour-terre)"
          stroke="var(--color-jour-soleil-pale)"
          strokeWidth="0.5"
        />
        <path
          d="M8 5 C 11 11, 16 14, 19 12 C 15 9, 13 6, 11 3 Z"
          fill="var(--color-jour-terre)"
          stroke="var(--color-jour-soleil-pale)"
          strokeWidth="0.5"
        />
        <path
          d="M-9 -5 C -12 -10, -16 -11, -18 -9 C -15 -7, -12 -4, -9 -2 Z"
          fill="var(--color-jour-terre)"
          stroke="var(--color-jour-soleil-pale)"
          strokeWidth="0.5"
        />
        <path
          d="M4 -7 C 5 -12, 9 -14, 11 -12 C 8 -10, 7 -7, 7 -4 Z"
          fill="var(--color-jour-terre)"
          stroke="var(--color-jour-soleil-pale)"
          strokeWidth="0.5"
        />
      </g>
      {/* Poissons du lagon */}
      <g transform="translate(142 154) rotate(-12)">
        <path
          d="M0 0 C 4 -4, 12 -4, 15 0 C 12 4, 4 4, 0 0 Z"
          fill="var(--color-jour-soleil)"
          opacity="0.95"
        />
        <path d="M0 0 L -5 -3.5 L -5 3.5 Z" fill="var(--color-vellum)" opacity="0.95" />
        <circle cx="10.5" cy="-1" r="0.8" fill="var(--color-jour-ombre)" />
      </g>
      <g transform="translate(162 164) rotate(8)">
        <path
          d="M0 0 C 3 -3, 9 -3, 11 0 C 9 3, 3 3, 0 0 Z"
          fill="var(--color-vellum)"
          opacity="0.9"
        />
        <path d="M0 0 L -4 -2.6 L -4 2.6 Z" fill="var(--color-jour-soleil)" opacity="0.9" />
        <circle cx="7.5" cy="-0.8" r="0.7" fill="var(--color-jour-ombre)" />
      </g>
      <g transform="translate(134 168) rotate(-4)">
        <path
          d="M0 0 C 2.5 -2.5, 7.5 -2.5, 9 0 C 7.5 2.5, 2.5 2.5, 0 0 Z"
          fill="var(--color-jour-terre)"
          opacity="0.9"
        />
        <path d="M0 0 L -3.5 -2.2 L -3.5 2.2 Z" fill="var(--color-jour-feuille)" opacity="0.9" />
      </g>
      {/* Voile clair de la zone basse */}
      <rect x="0" y="176" width="200" height="104" fill={`url(#${fade})`} />
      {/* Ornement : éventail de mer, coraux et cadre côtelé */}
      <g transform="translate(30 30)">
        <path
          d="M0 0 L -22 -16 A 27 27 0 0 1 6 -26 Z"
          fill="var(--color-jour-terre)"
          opacity="0.18"
        />
        <g stroke="var(--color-brass-deep)" strokeWidth="0.7" fill="none" opacity="0.6">
          <path d="M0 0 L -22 -16" />
          <path d="M0 0 L -18 -22" />
          <path d="M0 0 L -10 -26" />
          <path d="M0 0 L -1 -27" />
          <path d="M0 0 L 6 -26" />
          <path d="M-22 -16 A 27 27 0 0 1 6 -26" strokeWidth="0.9" />
          <path d="M-17 -20 A 20 20 0 0 1 2 -24" opacity="0.6" />
        </g>
        <circle cx="0" cy="0" r="1.6" fill="var(--color-jour-soleil)" opacity="0.9" />
      </g>
      <g transform="translate(170 30) scale(-1 1)">
        <path
          d="M0 0 L -22 -16 A 27 27 0 0 1 6 -26 Z"
          fill="var(--color-jour-terre)"
          opacity="0.18"
        />
        <g stroke="var(--color-brass-deep)" strokeWidth="0.7" fill="none" opacity="0.6">
          <path d="M0 0 L -22 -16" />
          <path d="M0 0 L -18 -22" />
          <path d="M0 0 L -10 -26" />
          <path d="M0 0 L -1 -27" />
          <path d="M0 0 L 6 -26" />
          <path d="M-22 -16 A 27 27 0 0 1 6 -26" strokeWidth="0.9" />
          <path d="M-17 -20 A 20 20 0 0 1 2 -24" opacity="0.6" />
        </g>
        <circle cx="0" cy="0" r="1.6" fill="var(--color-jour-soleil)" opacity="0.9" />
      </g>
      {/* Branches de corail dans les coins bas */}
      <g
        stroke="var(--color-jour-terre)"
        strokeWidth="1.6"
        fill="none"
        strokeLinecap="round"
        opacity="0.75"
      >
        <path d="M10 190 C 16 182, 14 176, 20 170 M16 182 C 22 180, 26 182, 28 178 M14 176 C 10 174, 8 170, 10 166" />
        <path d="M14 186 C 20 188, 24 190, 28 188" />
      </g>
      <g
        stroke="var(--color-brass-deep)"
        strokeWidth="1.3"
        fill="none"
        strokeLinecap="round"
        opacity="0.7"
      >
        <path d="M190 190 C 184 182, 186 176, 180 170 M184 182 C 178 180, 174 182, 172 178 M186 176 C 190 174, 192 170, 190 166" />
        <path d="M186 186 C 180 188, 176 190, 172 188" />
      </g>
      <g fill="var(--color-jour-soleil)" opacity="0.8">
        <circle cx="20" cy="170" r="1.2" />
        <circle cx="28" cy="178" r="1.1" />
        <circle cx="10" cy="166" r="1" />
        <circle cx="180" cy="170" r="1.2" />
        <circle cx="172" cy="178" r="1.1" />
        <circle cx="190" cy="166" r="1" />
      </g>
      <g fill="none">
        <rect
          x="10"
          y="10"
          width="180"
          height="260"
          rx="14"
          stroke="var(--color-brass-deep)"
          strokeWidth="0.9"
          opacity="0.55"
        />
        <rect
          x="14"
          y="14"
          width="172"
          height="252"
          rx="11"
          stroke="var(--color-verdigris)"
          strokeWidth="0.5"
          opacity="0.4"
        />
      </g>
    </>
  );
}
