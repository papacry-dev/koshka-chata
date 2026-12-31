// The room owns the background, inventory and feedback. The actor only draws
// the cat and reports strokes. Nothing here writes game state.
import { mountCat, poseFor, emotionFor, headAnchor, REACTIONS, EMOTIONS } from './cat-live.js';
import { ITEMS, breedInfo } from './shared.js';
import { mountToyScene } from './wardrobe-v2/toy-scene.js';
import { canMove, nextGap, pickMove, planMove, rootStyle, MOVE_GAP, ROLL_STROKES, ROLL_WINDOW } from './cat-moves.js';

const number = n => Math.round(n * 100) / 100;
const lerp = (a,b,t) => a + (b-a)*t;
const {sin, cos} = Math;

function mix(a,b,t) {
  let hex = '#';
  for (const i of [1,3,5]) {
    const read = x => parseInt(x.slice(i,i+2),16);
    hex += Math.round(lerp(read(a),read(b),t)).toString(16).padStart(2,'0');
  }
  return hex;
}
const scene = `<svg class="symbols" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <defs>
    <path id="room-star" d="M0 -10 Q1 -1 8 0Q1 1 0 10Q-1 1 -8 0Q-1 -1 0 -10"/>
    <g id="room-paw">
      <path d="M-10 6C-10 3 -7 1 -5 -2Q0 -8 5 -2C7 1 10 3 10 6C10 13 4 9 0 9S-10 13 -10 6"/>
      <ellipse cx="-11" cy="-4" rx="3" ry="4.3" transform="rotate(-28 -11 -4)"/>
      <ellipse cx="-4" cy="-10" rx="3.2" ry="4.6" transform="rotate(-10 -4 -10)"/>
      <ellipse cx="4" cy="-10" rx="3.2" ry="4.6" transform="rotate(10 4 -10)"/>
      <ellipse cx="11" cy="-4" rx="3" ry="4.3" transform="rotate(28 11 -4)"/>
    </g>
    <linearGradient id="room-heartPink" x2="0" y2="1">
      <stop stop-color="#ff97a1"/><stop offset="1" stop-color="#f35373"/>
    </linearGradient>
    <g id="room-heart">
      <path d="M0 -6C6 -15 18 -7 9 3Q6 7 0 11Q-6 7 -9 3C-18 -7 -6 -15 0 -6" fill="url(#room-heartPink)" stroke="#c63660" stroke-width="1.4"/>
      <path d="M-8 -4q0 -2 2 -2" fill="none" stroke="#ffecdc" stroke-width="2.4" stroke-linecap="round"/>
    </g>
    <g id="room-note" stroke-linecap="round" stroke-linejoin="round">
      <path d="M-4 7V-10L11 -13V4M-4 -5L11 -8" fill="none" stroke="#fff8ec" stroke-width="7.5"/>
      <ellipse cx="-8.5" cy="7.5" rx="5.8" ry="4.4" transform="rotate(-20 -8.5 7.5)" fill="#fff8ec" stroke="#fff8ec" stroke-width="5"/>
      <ellipse cx="6.5" cy="4.5" rx="5.8" ry="4.4" transform="rotate(-20 6.5 4.5)" fill="#fff8ec" stroke="#fff8ec" stroke-width="5"/>
      <path d="M-4 7V-10L11 -13V4M-4 -5L11 -8" fill="none" stroke="#6c3fb4" stroke-width="3"/>
      <ellipse cx="-8.5" cy="7.5" rx="5.8" ry="4.4" transform="rotate(-20 -8.5 7.5)" fill="#a47cf4" stroke="#6c3fb4" stroke-width="2"/>
      <ellipse cx="6.5" cy="4.5" rx="5.8" ry="4.4" transform="rotate(-20 6.5 4.5)" fill="#a47cf4" stroke="#6c3fb4" stroke-width="2"/>
      <path d="M-11 6q1 -2.5 3.5 -3" fill="none" stroke="#efe4ff" stroke-width="1.6"/>
    </g>
    <g id="room-drop">
      <path d="M0 -13C5 -5 8 -1 8 4A8 8 0 0 1 -8 4C-8 -1 -5 -5 0 -13Z" fill="#aee8ff" stroke="#fff" stroke-width="5" stroke-linejoin="round"/>
      <path d="M0 -13C5 -5 8 -1 8 4A8 8 0 0 1 -8 4C-8 -1 -5 -5 0 -13Z" fill="#aee8ff" stroke="#3f7fb5" stroke-width="2" stroke-linejoin="round"/>
      <path d="M-3.6 1.5Q-4.2 5.6 -1 7.6" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
    </g>
    <g id="room-sun">
      <circle r="6.7" fill="#ffbd3d" stroke="#ed8325" stroke-width="1.5"/>
      <path d="M0 -10v-2M0 10v2M10 0h2M-10 0h-2M7 7l2 2M-7 7l-2 2M-7 -7l-2 -2M7 -7l2 -2" stroke="#f59929" stroke-width="2.5" stroke-linecap="round"/>
    </g>
    <g id="room-moon">
      <path d="M2 -11A11 11 0 1 0 11 4Q-2 5 2 -11Z" fill="#b59af4" stroke="#7854a1" stroke-width="1.6" stroke-linejoin="round"/>
      <use href="#room-star" transform="translate(8,-6) scale(.5)" fill="#ffb138"/>
    </g>
    <linearGradient id="room-china" x2=".25" y2="1">
      <stop stop-color="#ffcf94"/><stop offset=".52" stop-color="#ff9670"/><stop offset="1" stop-color="#da5760"/>
    </linearGradient>
    <linearGradient id="room-food" x2=".1" y2="1">
      <stop stop-color="#f6aa57"/><stop offset=".65" stop-color="#be612d"/><stop offset="1" stop-color="#763334"/>
    </linearGradient>
    <g id="room-dishBack" stroke="#803e3d" stroke-linejoin="round">
      <path d="M-33 0Q-43 13 -42 19C-42 31 42 31 42 19Q43 14 33 0Z" stroke-width="2.6" fill="url(#room-china)"/>
      <path d="M-40 15C-37 27 34 27 40 15Q45 25 0 25Q-46 25 -40 15" fill="#bb444d" stroke="none"/>
      <ellipse rx="34" ry="10" fill="#fff1c6" stroke-width="2.5"/>
      <ellipse rx="28" ry="6.5" fill="#a74640" stroke="none"/>
      <ellipse cy="2.5" rx="24" ry="4.2" fill="#cf694f" stroke="none"/>
    </g>
    <g id="room-kibble">
      <path d="M-28 1Q-29 -6 -21 -6Q-19 -13 -12 -11C-11 -17 -3 -18 1 -14Q7 -18 11 -12Q19 -14 20 -7Q27 -7 28 1C27 10 -26 10 -28 1" fill="url(#room-food)" stroke="#713133" stroke-width="2.3"/>
      <path d="M-23 0q4 -6 8 -1q1 -5 6 -5M-4 4q-1 -7 6 -7M7 -7q-4 -2 -7 0M11 1q4 -5 8 0M-12 -10l3 1" fill="none" stroke="#8c4324" stroke-width="2.6" stroke-linecap="round"/>
      <path d="M-18 -6l2 -1M-6 -12l2 -.5M3 -11l2 -1M14 -7l1 1M6 2h1" stroke="#ffce7c" stroke-width="3.5" stroke-linecap="round"/>
    </g>
    <g id="room-dishFront">
      <path d="M-34 0C-31 13 31 13 34 0" fill="none" stroke="#89403b" stroke-width="5"/>
      <path d="M-34 0C-31 12 31 12 34 0" fill="none" stroke="#ffedbe" stroke-width="3.2"/>
      <path d="M-12 15Q-6 7 5 14L11 11Q13 15 11 19L5 16Q-5 23 -12 15" fill="#fff4dc"/>
      <circle cx="-7" cy="14.8" r="1.2" fill="#b95243"/>
      <path d="M-33 9l-2 5" stroke="#ffdbab" stroke-width="4" stroke-linecap="round"/>
    </g>
    <radialGradient id="room-wool" cx=".32" cy=".2" r=".85">
      <stop stop-color="#ffacb9"/><stop offset=".55" stop-color="#ff6887"/><stop offset="1" stop-color="#d73963"/>
    </radialGradient>
    <g id="room-ball">
      <circle r="30" fill="url(#room-wool)" stroke="#8a344e" stroke-width="2.8"/>
      <g fill="none" stroke-linecap="round">
        <path d="M-28 9Q-12 -10 16 -24M-22 19Q-6 -2 24 -16M-18 22Q3 0 26 -10M-11 26Q10 5 29 -3M-29 1Q-15 -14 8 -27M-7 -16Q-12 -24 -17 -24M-13 -12Q-20 -20 -21 -19M-20 -8L-25 -13M0 -21L-6 -28M-4 20L6 28M1 14Q7 22 14 26M7 11Q16 20 21 20M15 6L25 14M21 3L28 8" stroke="#a42150" stroke-opacity=".68" stroke-width="2.8"/>
        <path d="M-26 13Q-9 -7 20 -21M-19 19Q-1 -1 24 -13M-15 24Q-2 10 14 1M-26 -4L-12 -15M-10 -14L-16 -20M6 17L12 22M14 12L19 16M20 6L26 10" stroke="#ffbcc6" stroke-opacity=".72" stroke-width="2.4"/>
        <path d="M-20 1L-15 -4M-10 -8L-8 -10M-14 8L-9 3" stroke="#ffe1dc" stroke-width="3.2"/>
      </g>
    </g>
    <linearGradient id="room-hand" x2=".2" y2="1">
      <stop stop-color="#fff5cc"/><stop offset="1" stop-color="#ffb169"/>
    </linearGradient>
    <g id="room-stroke">
      <path d="M19 54C12 51 14 46 8 40L3 32C0 25 5 22 10 26L15 32L13 11C12 5 20 4 21 10L23 23L24 5C24 0 32 0 32 6L32 22L36 9C38 4 45 6 44 12L41 26L46 18C49 13 55 17 53 22L48 39Q46 47 40 51L38 56Z" fill="url(#room-hand)" stroke="#884039" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M22 30Q30 31 30 38M16 10L17 19M27 6V15" fill="none" stroke="#fff7d2" stroke-width="2.4" stroke-linecap="round"/>
      <use href="#room-heart" transform="translate(34 35) rotate(8) scale(.82)"/>
    </g>
    <linearGradient id="room-metal" x2=".25" y2="1">
      <stop stop-color="#d0f7fa"/><stop offset=".6" stop-color="#80c4ec"/><stop offset="1" stop-color="#5494d0"/>
    </linearGradient>
    <g id="room-scoop" stroke="#404675" stroke-linejoin="round">
      <path d="M-4 7V-16Q-9 -30 0 -31Q9 -30 4 -16V7Z" fill="#ffd080" stroke-width="2.8"/>
      <path d="M-15 0Q0 -5 15 0Q19 1 19 6L17 26Q0 33 -17 26L-19 6Q-19 1 -15 0Z" fill="url(#room-metal)" stroke-width="3"/>
      <path d="M-16 21Q1 26 16 21M-9 8V16M0 6V17M9 8V16" fill="none" stroke-linecap="round" stroke-width="3"/>
      <path d="M-14 10L-14 5L-8 4M-1 -25V-21" fill="none" stroke="#fffde7" stroke-width="3" stroke-linecap="round"/>
    </g>
    <symbol id="room-icon-feed" viewBox="-50 -38 100 74">
            <use href="#room-dishBack"/><use href="#room-kibble"/><use href="#room-dishFront"/>
          </symbol>
    <symbol id="room-icon-play" viewBox="-45 -40 90 80">
            <path d="M0 20C25 44 34 12 40 22" fill="none" stroke="#943453" stroke-width="5" stroke-linecap="round"/>
            <use href="#room-ball" x="-5"/>
          </symbol>
    <symbol id="room-icon-pet" viewBox="0 0 72 72">
            <use href="#room-stroke" transform="translate(7 11) rotate(-16 29 30) scale(.94)"/>
            <use href="#room-heart" transform="translate(54 14) rotate(16) scale(.83)"/>
          </symbol>
    <symbol id="room-icon-litter" viewBox="-38 -38 76 76">
            <use href="#room-scoop" transform="rotate(32)"/>
            <use href="#room-star" x="-19" y="-17" fill="#fff8bc" stroke="#ca8843" stroke-width="1.8" stroke-linejoin="round"/>
            <use href="#room-star" transform="translate(23 12) scale(.67)" fill="#fff9c1" stroke="#ca8843" stroke-width="2"/>
          </symbol>
  </defs>
</svg>
<div class="backdrop" aria-hidden="true">
  <svg class="room-art" viewBox="0 0 402 580" preserveAspectRatio="none">
    <defs>
      <linearGradient id="room-wall" x2=".21" y2="1">
        <stop stop-color="var(--wallTop)"/><stop offset=".56" stop-color="var(--wallMid)"/><stop offset="1" stop-color="var(--wallBase)"/>
      </linearGradient>
      <linearGradient id="room-sky" x2="0" y2="1">
        <stop stop-color="var(--skyTop)"/><stop offset=".48" stop-color="var(--skyMid)"/><stop offset="1" stop-color="var(--skyBase)"/>
      </linearGradient>
      <radialGradient id="room-halo">
        <stop stop-color="#fffaca" stop-opacity=".8"/><stop offset=".4" stop-color="#ffe087" stop-opacity=".4"/><stop offset="1" stop-color="#ffbb6d" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="room-light">
        <stop stop-color="#fff3b5" stop-opacity=".85"/><stop offset="1" stop-color="#fff2ce" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="room-drape">
        <stop stop-color="#b45a59"/><stop offset=".42" stop-color="#f29175"/><stop offset=".56" stop-color="#cb6062"/>
        <stop offset=".83" stop-color="#ffad80"/><stop offset="1" stop-color="#ffd397"/>
      </linearGradient>
      <linearGradient id="room-wood" x2="0" y2="1">
        <stop stop-color="var(--woodTop)"/><stop offset="1" stop-color="var(--woodBase)"/>
      </linearGradient>
      <linearGradient id="room-floor" x2=".04" y2="1">
        <stop stop-color="var(--floorTop)"/><stop offset=".35" stop-color="var(--floorMid)"/><stop offset="1" stop-color="var(--floorBase)"/>
      </linearGradient>
      <linearGradient id="room-beam" x2=".2" y2="1">
        <stop stop-color="var(--beam)" stop-opacity=".32"/><stop offset="1" stop-color="var(--beam)" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="room-carpet" cx=".4" cy=".35" r=".7">
        <stop stop-color="var(--matHi)"/><stop offset="1" stop-color="var(--matLo)"/>
      </radialGradient>
      <radialGradient id="room-shade">
        <stop stop-color="#321539" stop-opacity=".58"/><stop offset="1" stop-color="#321539" stop-opacity="0"/>
      </radialGradient>
      <radialGradient id="room-linen" cx=".34" cy=".13" r=".9">
        <stop stop-color="#ffcf96"/><stop offset=".6" stop-color="#f48777"/><stop offset="1" stop-color="#c35662"/>
      </radialGradient>
      <linearGradient id="room-leaf" x2=".4" y2="1">
        <stop stop-color="#c0d978"/><stop offset=".6" stop-color="#59a575"/><stop offset="1" stop-color="#236b64"/>
      </linearGradient>
      <g id="room-sprig">
        <path d="M0 0Q-22 -7 -4 -38Q-2 -42 1 -38Q20 -8 0 0" fill="url(#room-leaf)" stroke="#276261" stroke-width="1.3"/>
        <path d="M0 1Q-3 -12 -2 -29" stroke="#325b49" opacity=".4" stroke-width="1.6" fill="none"/>
      </g>
      <pattern id="room-paper" width="46" height="54" patternUnits="userSpaceOnUse">
        <path d="M0 0V54" stroke="#ffcf96" stroke-width="22" opacity=".06"/>
        <use href="#room-star" transform="translate(23 15) scale(.58)" fill="#ffe2b3" opacity=".22"/>
        <circle cx="2" cy="42" r="2.2" fill="#ffe2b3" opacity=".22"/>
      </pattern>
      <g id="room-bulb">
        <circle cy="8" r="31" fill="url(#room-halo)"/>
        <rect x="-3.1" y="-2" width="6.2" height="9" rx="2" fill="#763d4d"/>
        <circle cy="9" r="5.5" fill="#ffcc66"/>
        <ellipse cy="8" rx="4.3" ry="5" fill="#fff9c9"/>
      </g>
      <g id="room-diamond" fill="#fff1c8">
        <path d="M-13 0L0 -5L13 0L0 5Z"/><circle cx="20" r="1.8"/>
      </g>
    </defs>

    <!-- The window and the rooftops stay behind every moving part. -->
    <path fill="url(#room-wall)" d="M0 0H402V361H0Z"/>
    <path fill="url(#room-paper)" d="M0 0H402V345H0Z"/>
    <ellipse fill="url(#room-halo)" cx="410" cy="209" rx="154" ry="215" opacity=".54"/>
    <path d="M0 302H402V351H0Z" fill="url(#room-wood)"/>
    <path d="M0 332H402M0 305H402" stroke="var(--line)" stroke-width="4" opacity=".45"/>
    <path d="M0 309H402M0 337H402" stroke="#ffda99" stroke-width="3" opacity=".43"/>
    <path fill="url(#room-sky)" d="M0 0H246V249H0Z"/>
    <g class="by-night">
      <g fill="#fff8d3" id="room-stars"></g>
      <g transform="translate(76 115) rotate(-14)">
        <circle r="52" fill="url(#room-light)" opacity=".6"/>
        <path d="M7 -20A21 21 0 1 0 19 12A20 20 0 0 1 7 -20" fill="#fff7ba"/>
        <use href="#room-star" x="15" y="-8" fill="#fff7cc" transform="scale(.75)"/>
      </g>
    </g>
    <g class="by-day">
      <circle cx="77" cy="113" r="87" fill="url(#room-halo)"/>
      <circle cx="77" cy="113" r="23" fill="#fffeca"/>
      <path d="M18 150Q36 125 56 143Q76 136 90 152Q43 158 18 150M136 87Q154 72 168 75Q188 41 220 67Q237 61 252 80L252 86Z" fill="#fff5dc" opacity=".8"/>
    </g>
    <path d="M0 196Q33 162 81 182Q118 154 157 171Q201 143 249 163V249H0Z" fill="var(--far)" opacity=".67"/>
    <path d="M0 215L60 179L110 203V181H131V192L194 185L246 210V248H0Z" fill="var(--far)"/>
    <path d="M0 225L37 200L82 211V230L105 218V191L113 188V176H122V186L147 178L174 199V212L201 199L246 204V246H0Z" fill="var(--near)"/>
    <path d="M48 215h8v8h-8zM64 215h8v8h-8zM127 203h7v10h-7zM142 203h7v10h-7zM213 210h8v8h-8z" fill="#ffe69b" opacity=".88"/>
    <path fill="none" d="M123 0V245M0 160H244M238 0V249" stroke="var(--line)" stroke-width="14"/>
    <path fill="none" d="M123 0V244M0 160H245M238 0V249" stroke="var(--frame)" stroke-width="10"/>
    <path fill="none" d="M118 0V244M0 155H238M233 0V249" stroke="var(--shine)" stroke-width="2"/>
    <path d="M54 0H87L0 118V73ZM206 0H226L120 149H103Z" fill="#fff" opacity=".07"/>
    <rect x="-18" y="248" width="275" height="21" rx="6" fill="#541f47" opacity=".21"/>
    <rect x="-14" y="239" width="275" height="18" rx="6" fill="url(#room-wood)" stroke="var(--line)" stroke-width="2"/>
    <path d="M0 242H256" stroke="var(--shine)" stroke-width="5" stroke-linecap="round"/>
    <g class="fabric">
      <path d="M-23 -10H63Q53 86 16 177Q33 217 32 266Q-1 285 -23 271Z" stroke="#a45758" fill="url(#room-drape)" stroke-width="2"/>
      <path d="M31 0Q32 66 9 156M5 187Q19 225 16 267" fill="none" stroke="#9d424e" opacity=".42" stroke-width="4"/>
      <path d="M-7 162L17 169Q25 174 18 182L-7 179Z" fill="#fac568" stroke="#b56b3a" stroke-width="2"/>
    </g>
    <path d="M17 177L244 172L380 415L170 420Z" fill="url(#room-beam)"/>

    <!-- Garland, wall shelf and succulent -->
    <path d="M220 -9Q314 142 418 61" fill="none" stroke="var(--line)" stroke-width="2.4"/>
    <g id="room-lights"></g>
    <g class="furnishings" data-shelf="">
      <path d="M305 252H405V274H306Z" opacity=".19" fill="#5c2640"/>
      <path d="M331 256V283L355 257M386 258V282L410 258" fill="#9e5951" stroke="#773749" stroke-width="2"/>
      <rect x="297" y="242" width="123" height="17" rx="5" fill="url(#room-wood)" stroke="#763f46" stroke-width="2"/>
      <path d="M303 245H402" stroke="#ffd59a" stroke-width="4" stroke-linecap="round"/>
      <g stroke="#754244" stroke-width="1.7">
        <rect x="308" y="229" width="75" height="13" rx="3" fill="#ea7664"/>
        <rect x="318" y="216" width="63" height="13" rx="3" fill="#579c9b"/>
      </g>
      <path d="M316 232v7m4 -7v7m38 -7v7m-33 -20v7m9 -7v7" stroke="#ffdc99" stroke-width="2"/>
      <g transform="translate(349 182)">
        <use href="#room-sprig" transform="rotate(-45) scale(1 1.24)"/>
        <use href="#room-sprig" transform="rotate(35) scale(1.28 1.4)"/>
        <use href="#room-sprig" transform="rotate(-10) scale(1.12 1.57)"/>
        <use href="#room-sprig" transform="rotate(-75) scale(1.1 1.12)"/>
        <use href="#room-sprig" transform="rotate(70) scale(1.12)"/>
        <use href="#room-sprig" transform="rotate(17) scale(.96)"/>
        <path d="M-22 -2L-16 30Q0 38 16 30L22 -2Z" fill="url(#room-linen)" stroke="#864043" stroke-width="2"/>
        <rect x="-25" y="-5" width="50" height="11" rx="4" fill="#ffbf79" stroke="#8c4942" stroke-width="2"/>
        <path d="M-17 11L-9 18L0 11L8 18L17 11" fill="none" stroke="#fff3c0" stroke-width="3"/>
      </g>
      <g transform="translate(391 207) rotate(8)">
        <rect x="-7" y="-12" width="17" height="46" rx="3" stroke="#774144" stroke-width="2" fill="#f2ab56"/>
        <path d="M-4 -6H7M-4 26H7" stroke="#fff1cc" stroke-width="2"/>
      </g>
    </g>
    <path fill="url(#room-floor)" d="M0 348H402V580H0Z"/>
    <g stroke="var(--line)" stroke-width="2" fill="none" opacity=".45">
      <path d="M0 349H402M0 375H402M0 414H402M0 474H402M0 549H402M0 412L91 350M0 541L149 349M122 580L184 350M267 580L216 350M400 540L254 349M402 411L312 350"/>
      <path opacity=".5" stroke-linecap="round" d="M9 434l14 -21M19 536l24 -32M35 523l12 -16M56 530l-5 7m295 -136l23 21m-14 -23l6 6m20 101l18 21m-34 -14l13 17m-45 9l-18 -29"/>
    </g>
    <path d="M0 379L165 349H247L70 484H0Z" fill="var(--beam)" opacity=".16"/>
    <!-- Woven rug -->
    <ellipse cx="199" cy="456" rx="222" ry="94" fill="#502346" opacity=".28"/>
    <ellipse cx="199" cy="448" rx="216" ry="93" stroke="var(--edge)" stroke-width="6" fill="url(#room-carpet)"/>
    <g fill="none" stroke="#fff1cf">
      <ellipse cx="199" cy="448" rx="213" ry="90" stroke-width="4" opacity=".74" stroke-dasharray="2.5 1.5"/>
      <ellipse cx="199" cy="448" rx="205" ry="85" stroke-width="2.6" opacity=".66"/>
      <ellipse cx="199" cy="448" rx="179" ry="67" stroke-width="2.8" opacity=".66"/>
      <ellipse cx="199" cy="448" rx="171" ry="62" stroke-width="1.8" stroke-dasharray="6 6" opacity=".52"/>
    </g>
    <g id="room-weave" opacity=".7"></g>
    <g class="room-home"></g>
    <g id="room-motes" fill="#fff6c6"></g>
  </svg>
</div>

<button type="button" class="pet-wrap live-actor" data-a="poke" aria-label="Коснуться питомца"></button>
<div class="room-fx" aria-hidden="true">
  ${[[-1.3,-.4,0],[1.2,-.95,-.8],[-1.1,.95,-1.6],[1.35,.6,-2.4]].map(([x,y,d]) =>
    `<i class="fx-spark" style="--x:${x};--y:${y};animation-delay:${d}s"><svg viewBox="-12 -12 24 24"><use href="#room-star"/></svg></i>`).join('')}
  <i class="fx-sweat" style="--x:-.78;--y:-.42"><svg viewBox="-16 -16 32 32"><use href="#room-drop"/></svg></i>
  <i class="fx-sweat" style="--x:-.92;--y:-.05;animation-delay:-1.5s"><svg viewBox="-16 -16 32 32"><use href="#room-drop"/></svg></i>
</div>
<svg class="room-gear" viewBox="0 0 402 580" preserveAspectRatio="none" aria-hidden="true"></svg>
<button type="button" class="prop dish" data-a="act" data-v="feed" aria-label="Кормить">
  <svg viewBox="-50 -30 100 68" aria-hidden="true">
    <ellipse cy="22" rx="50" ry="16" fill="url(#room-shade)"/>
    <use href="#room-dishBack"/>
    <g class="portion"><use href="#room-kibble"/></g>
    <use href="#room-dishFront"/>
    <g class="crumbs" fill="#c56f35" stroke="#6f3132" stroke-width="1.4">
      <circle cx="-9" cy="-4" r="4.4" style="--cx:-24px;--cy:-24px"/>
      <circle cx="6" cy="-5" r="3.8" style="--cx:21px;--cy:-29px;animation-delay:.22s"/>
      <circle cx="-2" cy="-6" r="3.4" style="--cx:-9px;--cy:-33px;animation-delay:.41s" fill="#f2a95b"/>
      <circle cx="12" cy="-3" r="4.1" style="--cx:30px;--cy:-19px;animation-delay:.58s"/>
      <circle cx="-14" cy="-2" r="3.2" style="--cx:-31px;--cy:-15px;animation-delay:.33s" fill="#f2a95b"/>
    </g>
  </svg>
</button>
<button type="button" class="prop yarn" data-a="act" data-v="play" aria-label="Играть">
  <svg viewBox="-42 -42 84 84" aria-hidden="true">
    <ellipse cy="29" rx="42" ry="13" fill="url(#room-shade)"/>
    <g stroke-linecap="round" fill="none" stroke="#973351" stroke-width="5.5">
      <path id="room-thread" d="M-10 24C-19 45 -56 29 -67 25C-98 14 -97 43 -79 35C-63 28 -91 17 -113 31"/>
      <use href="#room-thread" stroke="#ff8dad" stroke-width="2.8"/>
    </g>
    <use class="roll" href="#room-ball"/>
  </svg>
</button>
<button type="button" class="prop tray" data-a="act" data-v="litter" aria-label="Убрать лоток">
  <svg viewBox="0 0 120 98" aria-hidden="true">
    <ellipse cx="60" cy="85" rx="60" ry="12" fill="url(#room-shade)"/>
    <path d="M6 58Q4 33 25 33H98Q117 33 114 58Z" fill="#5793c4" stroke="#394064" stroke-width="3"/>
    <path d="M9 56Q28 32 68 45Q89 38 110 56V69H10Z" fill="#ffe1ad" stroke="#b57d64" stroke-width="2"/>
    <path d="M31 48l3 -1m7 6h2m21 -2h2m14 -4h3m12 5h1" stroke="#d79c66" stroke-width="4" stroke-linecap="round"/>
    <use class="cleaner" href="#room-scoop"/>
    <path d="M5 55Q59 61 115 55L108 78Q106 85 95 85H25Q13 85 12 78Z" fill="url(#room-metal)" stroke="#383c62" stroke-width="3"/>
    <path d="M5 55Q59 61 115 55" stroke="#d4fffa" stroke-width="5" stroke-linecap="round"/>
    <use href="#room-paw" transform="translate(60 72) scale(.73)" fill="#ebffff"/>
    <g class="stink" fill="none" stroke-linecap="round">
      <path d="M38 34q-7 -7 0 -14t0 -14t0 -14" style="animation-delay:-1.7s"/>
      <path d="M60 30q7 -7 0 -14t0 -14t0 -14" style="animation-delay:-.6s"/>
      <path d="M82 34q-7 -7 0 -14t0 -14t0 -14" style="animation-delay:-2.3s"/>
    </g>
    <g class="spark" fill="#fff9c6" stroke="#de9447">
      <use href="#room-star" transform="translate(15 21) scale(1.2)"/>
      <use href="#room-star" transform="translate(35 10) scale(.72)"/>
    </g>
  </svg>
</button>
<div class="room-speech" role="status">
  <span></span>
  <svg viewBox="-16 -16 32 32" aria-hidden="true"><use href="#room-heart" transform="rotate(12)"/></svg>
</div>
<div class="room-clock">
  <svg viewBox="-15 -15 30 30" aria-hidden="true"><use href="#room-sun"/></svg>
  <time></time>
</div>`;

function decorate(find) {
  let seed=453;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const repeat = (n,fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
  find('#room-stars').innerHTML = repeat(48,i=>{
    const x = number(42+random()*192), y=number(random()*183);
    return i%8===0 ? `<use href="#room-star" transform="translate(${x} ${y}) scale(.54)"/>` :
      `<circle cx="${x}" cy="${y}" r="${number(random()*1.2+.5)}" opacity="${number(.42+random()*.56)}"/>`;
  });
  find('#room-lights').innerHTML = repeat(7,i=>{
    const u=.09+i*.145;
    const x=220*(1-u)**2 + 628*u*(1-u) + 418*u*u;
    const y=-9*(1-u)**2 + 284*u*(1-u) + 61*u*u;
    return `<use href="#room-bulb" transform="translate(${number(x)} ${number(y)}) rotate(${i%2?7:-6})"/>`;
  });
  find('#room-weave').innerHTML = repeat(30,i=>{
    const a=2*Math.PI*i/30;
    return `<use href="#room-diamond" transform="translate(${number(199+192*sin(a))} ${number(448+76*cos(a))}) scale(1 .4) rotate(${-i*12}) scale(1 2.4)"/>`;
  });
  find('#room-motes').innerHTML=repeat(29,i=>{
    const x=random()*402, y=random()*255+142;
    return i%7 ? `<circle opacity=".69" cx="${x}" cy="${y}" r="${random()*1.5}"/>` :
      `<use href="#room-star" transform="translate(${x} ${y}) scale(.63)" opacity=".9"/>`;
  });
}

const paintKeys = ('skyTop skyMid skyBase far near wallTop wallMid wallBase '+
  'line frame shine woodTop woodBase floorTop floorMid floorBase beam edge matHi matLo').split(' ');
const night='242257 6152a1 ce89bd 695691 433868 483661 9c7192 c38785 613f60 b68086 ffd899 c38478 764358 8e535e c57969 985669 a0c4ff 4a4965 b6d3c1 669caa';
const dawn='7769aa ffad98 fff3b1 de8f85 a75c78 925479 f0a181 ffc981 874758 eaa16e ffe9ac f3ac71 a5554e b85f50 f3a465 c66a51 ffe582 845560 c5e2c7 79adad';
const day='62bdeb acedff fff4c2 91c6b5 6a9b9f f5ac82 ffe1aa f7bb8e ac6150 ffc684 fff5c6 f6b575 c67053 d88359 ffc884 e69a6b fff5a6 517882 d0edcb 71bdba';
const dusk='5951a0 f3878d ffe289 b27292 7d5280 83446b e98a75 ffba76 854153 d78468 ffe6a4 e39462 90444f ab5250 f39559 b55c4f ffd67b 755361 cbe1bb 6aa5a5';
const times = [[0,night,1],[5,night,1],[6.5,dawn,.18],[9,day,0],[16,day,0],[18.5,dusk,.26],[20.5,night,1],[24,night,1]];
function updateClock(stage, now = new Date()) {
  const minutes = now.getHours()*60+now.getMinutes();
  const h=minutes/60;
  const k=times.findIndex(([time])=>time>h);
  const [lo,a,n1]=times[k-1], [hi,b,n2]=times[k];
  const ratio=(h-lo)/(hi-lo), darkness=lerp(n1,n2,ratio);
  const from=a.split(' '), to=b.split(' ');
  paintKeys.forEach((key,i)=>stage.style.setProperty('--'+key,mix('#'+from[i],'#'+to[i],ratio)));
  stage.style.setProperty('--night',darkness);
  stage.style.setProperty('--light',1-.17*darkness);
  stage.style.setProperty('--glint',mix('#ffe99d','#aecbff',darkness));
  const pad=n=>String(n).padStart(2,'0');
  const time=pad(Math.floor(h))+':'+pad(minutes%60);
  stage.querySelector('time').textContent = time;
  stage.querySelector('.room-clock use').setAttribute('href', darkness>.5 ? '#room-moon' : '#room-sun');
}


// Fixed coordinates in the same 402 × 580 space as the backdrop.
const furniture = {
  window: `<g transform="translate(26 134) scale(.77)" stroke="#89475b" stroke-width="2.5">
    <path d="M0 35L8 0M81 35L75 0" fill="none"/>
    <circle cx="8" r="5" fill="#fff9cb"/><circle cx="75" r="5" fill="#fff9cb"/>
    <path d="M0 28Q37 39 81 28Q74 62 38 61Q7 58 0 28Z" fill="url(#room-linen)"/>
    <path d="M3 34Q39 46 78 34" fill="none" stroke="#ffefbc" stroke-dasharray="5 4"/>
    <use href="#room-paw" transform="translate(40 49) scale(.58)" fill="#fff6d9" stroke="none"/></g>`,
  scratcher: `<g transform="translate(27 326)" stroke="#763f46" stroke-width="2.5">
    <ellipse rx="35" ry="11" fill="url(#room-linen)"/>
    <rect x="-13" y="-119" width="26" height="120" rx="6" fill="#f4bd75"/>
    <path d="${Array.from({length:14},(_,i) => `M-12 ${-110+i*8}l24 6`).join('')}" stroke="#b97448"/>
    <ellipse cy="-119" rx="22" ry="8" fill="url(#room-linen)"/>
    <path d="M19 -117Q29 -100 22 -84" fill="none"/>
    <circle cx="22" cy="-83" r="9" fill="url(#room-wool)"/></g>`,
  tree: `<g transform="translate(361 352)" stroke="#75404a" stroke-width="2.4">
    <rect x="-40" y="-9" width="85" height="16" rx="7" fill="url(#room-wood)"/>
    <rect x="-14" y="-193" width="28" height="186" fill="#eead6a"/>
    <path d="${Array.from({length:18},(_,i) => `M-13 ${-184+i*10}l26 6`).join('')}" stroke="#c87b4b"/>
    <rect x="-50" y="-199" width="93" height="18" rx="9" fill="#78c3ab"/>
    <rect x="-48" y="-91" width="97" height="16" rx="7" fill="url(#room-wood)"/>
    <rect x="-34" y="-151" width="68" height="61" rx="12" fill="url(#room-linen)"/>
    <path d="M-35 -128L-39 -163L-15 -149M14 -150L37 -163L33 -128" fill="#ed9285"/>
    <path d="M-20 -92V-115A20 20 0 0 1 20 -115V-92Z" fill="#78415c"/>
    <path d="M-34 -181V-156"/><circle cx="-34" cy="-153" r="9" fill="#ffe396"/></g>`,
  bed: `<g>
    <ellipse cx="44" cy="370" rx="108" ry="32" fill="url(#room-shade)"/>
    <g class="furnishings" id="room-cushion">
      <path d="M-22 354Q-25 305 1 287C34 265 99 269 123 303Q137 319 132 356Z" fill="url(#room-linen)" stroke="#9d4652" stroke-width="2.7"/>
      <path d="M-14 343Q-11 297 37 296Q105 290 116 338L113 351H-14Z" fill="#a4485c"/>
      <path d="M-8 336Q52 319 113 334V354H-8Z" fill="#ffd696"/>
      <g transform="translate(42 313) rotate(-13)">
        <path d="M0 -31Q6 -32 12 -16Q38 -16 30 -6L20 5Q26 32 15 26L0 18L-16 26Q-25 28 -19 5Q-44 -15 -26 -15L-11 -16Q-6 -30 0 -31Z" fill="#ffdb75" stroke="#ca7346" stroke-width="2.3"/>
        <path d="M-12 -10Q-6 -9 0 -25M-25 -9L-20 -9" stroke="#fff5bc" stroke-width="3.5" stroke-linecap="round" fill="none"/>
        <path d="M-12 0q4 5 8 0M4 0q4 5 8 0" fill="none" stroke="#9a5341" stroke-width="2.5" stroke-linecap="round"/>
      </g>
      <path d="M-26 320Q35 341 109 322Q127 319 130 334Q133 373 98 377Q21 392 -25 369Z" fill="url(#room-linen)" stroke="#914053" stroke-width="2.5"/>
      <path d="M-16 330Q40 350 123 331" stroke="#ffe2a0" fill="none" stroke-width="4"/>
      <path d="M-14 359Q45 380 121 356" stroke="#ffc796" stroke-dasharray="5 4" fill="none" stroke-width="2"/>
      <use href="#room-paw" transform="translate(42 354) rotate(-10) scale(.75)" fill="#fff0bd"/>
    </g>

    </g>`,
  fountain: `<g transform="translate(40 426) scale(.87)" stroke="#47527a" stroke-width="2">
    <ellipse cy="11" rx="40" ry="12" fill="url(#room-shade)" stroke="none"/>
    <path d="M-31 -12Q-30 18 0 15Q30 18 31 -12Z" fill="url(#room-metal)"/>
    <ellipse cy="-12" rx="31" ry="10" fill="#a4eeff"/>
    <rect x="-6" y="-37" width="12" height="27" rx="5" fill="#74bfdb"/>
    <path d="M-20 -12Q-15 -50 0 -32Q16 -50 19 -12" stroke="#fffcee" stroke-width="4" fill="none"/>
    <circle cy="-36" r="8" fill="#ffda5d"/><circle cx="14" cy="-43" r="3" fill="#baf3ff"/></g>`,
};

const toys = {
  tunnel: `<g transform="translate(353 405)" stroke="#67437f" stroke-width="3">
    <path d="M0 -30L41 -41Q74 -26 57 13L0 30Z" fill="#bd8be1"/>
    <path d="M29 -38Q54 -14 41 18M15 -34Q39 -14 26 23" fill="none" stroke="#ffe3b2" stroke-width="5"/>
    <ellipse rx="24" ry="30" fill="#deb2ff"/><ellipse rx="17" ry="23" fill="#583556"/></g>`,
  wand: `<g transform="translate(395 332)" stroke="#643451" stroke-width="2.5">
    <path d="M0 0L-16 -112" stroke-width="6"/><path d="M0 0L-16 -112" stroke="#ffc763" stroke-width="3"/>
    <path d="M-16 -112Q-43 -130 -42 -79" fill="none"/>
    <circle cx="-42" cy="-73" r="9" fill="url(#room-wool)"/>
    <path d="M-42 -64Q-57 -49 -39 -45Q-31 -52 -42 -64" fill="#75ded4"/></g>`,
  mouse: `<g transform="translate(126 487)" stroke="#654765" stroke-width="2">
    <path d="M-9 3Q-36 -14 -24 8" fill="none"/>
    <path d="M-15 4Q-12 -23 18 3Q13 11 -15 7Z" fill="#cebedc"/>
    <circle cx="2" cy="-8" r="6" fill="#ffb3c1"/><circle cx="11" cy="-1" r="1.3"/><circle cx="18" cy="3" r="2" fill="#ef718d"/></g>`,
  feather: `<g transform="translate(169 486) rotate(48)" stroke="#365f77" stroke-width="2">
    <path d="M0 15Q-18 0 0 -26Q13 -16 10 -5L5 -2L10 -1Q10 8 0 15" fill="#5cdbce"/>
    <path d="M0 23V-17M0 6L-6 -1M0 -4L6 -11" fill="none"/></g>`,
  laser: `<g transform="translate(219 487) rotate(16)" stroke="#38345c" stroke-width="2">
    <rect x="-17" y="-5" width="34" height="10" rx="4" fill="url(#room-metal)"/>
    <path d="M-9 -5V5M11 -5V5"/><circle cx="-3" cy="-2" r="3" fill="#ff5e74"/>
    <circle cx="-25" cy="2" r="3" stroke="#ffb589" fill="#f52446"/></g>`,
  robofish: `<g transform="translate(273 486)" stroke="#414163" stroke-width="2.3">
    <path d="M8 0L22 -10V10ZM-9 -6L4 -16L8 -7Z" fill="#62b6eb"/>
    <ellipse cx="-3" rx="16" ry="11" fill="#ffab47"/><path d="M0 -10V11" stroke="#fff2bb" stroke-width="5"/>
    <circle cx="-10" cy="-2" r="3" fill="#122945"/></g>`,
};

function tray(x, color, top) {
  return `<g transform="translate(${x} 540)" stroke="#674057" stroke-width="2" stroke-linejoin="round">
    <ellipse cy="7" rx="37" ry="9" fill="url(#room-shade)" stroke="none"/>
    ${top}
    <path d="M-29 -13L-24 5Q0 13 24 5L29 -13Z" fill="${color}"/>
    <ellipse cy="-13" rx="29" ry="5" fill="#ffe9be"/>
    <path d="M-16 -13h4m10 1h4m6 -2h7" stroke="#c48972"/>
    <use href="#room-paw" transform="translate(0 -1) scale(.41)" fill="#fff" stroke="none"/></g>`;
}

const trays = {
  tray_house: tray(125, '#e77c74', `<path d="M-25 -14V-28L0 -41L25 -28V-14" fill="#ffba7a"/>
    <path d="M-29 -26L0 -43L29 -26" stroke="#8f4852" stroke-width="5" fill="none"/>
    <path d="M-11 -15V-22A11 10 0 0 1 11 -22V-15" fill="#764056"/>`),
  tray_smart: tray(200, 'url(#room-metal)', `<rect x="-24" y="-36" width="48" height="25" rx="11" fill="#eefbff"/>
    <rect x="-15" y="-30" width="30" height="9" rx="4" fill="#46466c"/><path d="M-9 -26h11m4 0h3" stroke="#67ffb5"/>`),
  tray_gold: tray(275, '#f7af32', `<path d="M-24 -14L-28 -36L-13 -29L0 -43L13 -29L28 -36L24 -14Z" fill="#ffda52"/>
    <path d="M0 -36L6 -29L0 -22L-6 -29Z" fill="#ef4c6b"/>`),
};

export function roomItems(pet) {
  const owned = new Set(pet.items);
  const render = (art, has) => Object.entries(art).filter(([id]) => has(id))
    .map(([id, svg]) => `<g data-item="${id}"><title>${ITEMS[id].name}</title>${svg}</g>`).join('');
  const permanent = id => owned.has(id);
  return {
    home: render(furniture, permanent),
    gear: render(toys, id => pet.toys?.[id] === -1 || pet.toys?.[id] > 0) + render(trays, permanent),
  };
}

const lines = {
  idle:'Мяу! Поиграем?', happy:'Мур-мур!', hungry:'Мяу… Есть хочу!',
  sleep:'Хр-р-р…', sad:'Побудь со мной…', sick:'Мне нездоровится…',
  want:'Мяу! Поможешь?', pet:'Мур-р-р…', play:'Лови клубок!', eat:'Хрум-хрум!', litter:'В лотке чисто!',
};
const requests = {
  food:'Покорми меня!', play:'Сыграем в мини-игру?', cuddle:'Хочу на ручки!', litter:'Пора убрать лоток!',
  sleep:'Хочу спать…', door:'Открой дверь!', stuck:'Мяу! Спасай!', praise:'Похвали меня!',
};

// ---------- effects over the cat: drawing only, nothing here changes the game ----------
// Content: the mood at which she is drawn happy (poseFor).
const content = pet => pet.mood > 75;

/**
 * Quiet effects that last as long as the state: sparkles while she looks content, sweat while she is
 * hungry (even with a stronger face, say disgust at the tray), a smell over a dirty tray.
 */
export function ambientFx(pet, pose, emotion = null) {
  const awake = !pet.sleeping && pose !== 'sleep';
  return {
    sparkle: awake && (EMOTIONS[emotion]?.base || pose) === 'happy',
    sweat: awake && pose === 'hungry',
    stink: pet.clean != null && pet.clean <= 25,
  };
}

/**
 * A short burst when she is stroked: hearts rise from the head; content, she purrs and notes go up as well.
 * They start by the ears and drift outwards, round the speech bubble over the head.
 * Each particle: [kind, x and y from the centre of the head in head radii, delay in ms, which way it sways].
 */
export function petBurst(pet) {
  if (pet.sleeping) return [];
  const hearts = [['heart', -.72, -.6, 0, -1], ['heart', .74, -.66, 260, 1], ['heart', -.92, -.18, 560, -1]];
  return content(pet) ? [hearts[0], hearts[1], ['note', .98, -.2, 140, 1], ['note', -1, -.12, 430, -1]] : hearts;
}

/** One particle for a tap on the cat: a note when she purrs, a heart otherwise, nothing while she sleeps. */
export function tapBurst(pet, random = Math.random) {
  if (pet.sleeping) return null;
  const side = random() < .5 ? -1 : 1;
  return [content(pet) ? 'note' : 'heart', side * (.55 + .3 * random()), -.55, 0, side];
}

const SYMBOL = { heart: 'room-heart', note: 'room-note' };
const TAP_GAP = 300; // ms between two tap particles, however fast the taps
const MAX_POPS = 8;

// A surprise (a thing put on, a gift found) is news once on this phone: the room shows it the first time it sees it.
const SURPRISE_SHOW = 4000;
const seenSurprise = new Map(); // if the storage is refused
export function surpriseNews(pet, store = globalThis.localStorage) {
  const at = Number(pet?.surprise_at) || 0;
  if (!at || pet.sleeping) return false; // asleep: she sees it when she wakes up
  const key = `surprise-seen:${pet.id}`;
  let seen = seenSurprise.get(key) || 0;
  try { seen = Math.max(seen, Number(store?.getItem(key)) || 0); } catch { /* no storage */ }
  if (at <= seen) return false;
  seenSurprise.set(key, at);
  try { store?.setItem(key, String(at)); } catch { /* no storage */ }
  return true;
}

// Where she sits on the windowsill, in the backdrop's 402 × 580 units: the left pane, by the curtain.
const SILL = { x: 96, y: 239 };

/**
 * Where her moves can take her in this room, in the units of her SVG from her paws at home.
 * Boxes on the screen: the cat's, the backdrop's, the ball's (null when hidden), the name over the room;
 * `tall` is her height to the tips of the ears.
 */
export function moveRoom({ cat, art, ball, name }, tall) {
  if (!cat?.width || !art?.width) return {};
  const unit = cat.width / 400, feetX = cat.left + cat.width / 2, feetY = cat.top + cat.height * 340 / 370;
  const x = px => (px - feetX) / unit, y = px => (px - feetY) / unit;
  const sill = { x: x(art.left + art.width * SILL.x / 402), y: y(art.top + art.height * SILL.y / 580) };
  // Up there she looks far away: small enough for her ears to stay under the name over the room.
  const room = y(name ? name.bottom + 4 : art.top) - sill.y;
  sill.s = Math.min(.55, Math.max(.34, -room / tall));
  return {
    // A stroll keeps her body (about 90 units either side of the middle) inside the room.
    reach: Math.max(0, Math.min(-x(art.left), x(art.right)) - 90),
    sill: sill.y < -60 ? sill : null,
    ball: ball?.width ? { x: x(ball.left + ball.width / 2), y: y(ball.top + ball.height * .86) } : null,
  };
}

export function mountRoom(host, initial, options) {
  host.innerHTML = scene;
  const floor = mountToyScene(host);
  let playedToy;
  const find = selector => host.querySelector(selector);
  decorate(find);
  // Her own moves (cat-moves.js): one at a time, 20–40 s of quiet in between. The actor tells the room
  // every frame where she is (moved) and when she is back (settled).
  let moveTimer, lastMove = null, movedAt = -Infinity, asleep = !!initial.sleeping, strokes = [];
  const feeling = () => emotionFor({ ...pet, surprised: performance.now() < surprisedUntil }, action);
  options = { ...options, onMove: moved, onMoveEnd: settled };
  let pet = initial, inventory, actor, clock, timer, action, until, remaining;
  let surprisedUntil = 0, surpriseTimer;
  const fx = find('.room-fx'), still = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  let anchor, lastTap = -TAP_GAP;
  function display() {
    const state = poseFor(pet, action);
    const emotion = feeling();
    actor.update(pet, state, emotion);
    // A care, a wish, sleep or a surprise call her back home at once.
    if (actor.moving() && !canMove(pet, state, emotion)) actor.stop();
    host.dataset.mood = state;
    floor.update(pet, state, playedToy);
    const speech = emotion === 'surprised' ? 'Ого!' : state === 'want' ? requests[pet.want.kind] : null;
    const text = speech || lines[state];
    if (find('.room-speech span').textContent !== text) find('.room-speech span').textContent = text;
    host.classList.toggle('show-tray', action === 'litter' || (pet.clean <= 25 && state !== 'play'));
    host.classList.toggle('sweeping', action === 'litter');
    const ambient = ambientFx(pet, state, emotion);
    host.classList.toggle('fx-sparkle', ambient.sparkle);
    host.classList.toggle('fx-sweat', ambient.sweat);
    host.classList.toggle('dirty', ambient.stink);
    aim(EMOTIONS[emotion]?.base || state);
  }
  // The effects layer has the box of the cat's SVG: 400 × 370 units, the paws at (200, 340).
  const across = x => number((x + 200) / 4) + '%', down = y => number((y + 340) / 3.7) + '%';
  function aim(pose) {
    anchor = headAnchor(pet, pose);
    const { x, y, r } = anchor;
    for (const [key, value] of [['--hx', across(x)], ['--hy', down(y)], ['--rw', number(r / 4) + '%'], ['--rh', number(r / 3.7) + '%']]) {
      if (fx.style.getPropertyValue(key) !== value) fx.style.setProperty(key, value);
    }
  }
  function pop([kind, x, y, delay, sway]) {
    if (still?.matches || document.hidden) return;
    const old = fx.querySelectorAll('.fx-pop');
    if (old.length >= MAX_POPS) old[0].remove();
    const el = document.createElement('i');
    el.className = 'fx-pop fx-' + kind;
    // The place is fixed at birth, so a heart flies on when the cat changes pose.
    el.style.cssText = `left:${across(anchor.x + x * anchor.r)};top:${down(anchor.y + y * anchor.r)};--s:${sway};animation-delay:${delay}ms`;
    el.innerHTML = `<svg viewBox="-16 -16 32 32"><use href="#${SYMBOL[kind]}"/></svg>`;
    el.addEventListener('animationend', () => el.remove(), { once: true });
    fx.append(el);
  }
  function tapped() {
    const now = performance.now();
    if (now - lastTap < TAP_GAP) return;
    const particle = tapBurst(pet);
    if (!particle) return;
    lastTap = now;
    pop(particle);
  }
  const seconds = () => performance.now() / 1000;
  function later(wait = nextGap(), kind = null) {
    clearTimeout(moveTimer);
    moveTimer = setTimeout(() => { try { begin(kind); } catch (error) { options.onError(error); } }, wait * 1000);
  }
  function begin(kind) {
    if (document.hidden || actor.moving() || !canMove(pet, poseFor(pet, action), feeling())) return later();
    const box = el => el?.getBoundingClientRect();
    const room = moveRoom({
      cat: box(find('.live-actor')), art: box(find('.room-art')),
      ball: host.classList.contains('show-tray') ? null : box(find('.yarn')),
      name: box(host.parentElement?.querySelector('.room-identity')),
    }, actor.height());
    kind ??= pickMove({ sill: !!room.sill, ball: !!room.ball }, lastMove);
    if ((kind === 'jump' && !room.sill) || (kind === 'chase' && !room.ball)) return later();
    if (actor.move(planMove(kind, room))) lastMove = kind;
    else later();
  }
  // Every frame of a move: the speech bubble steps aside, the ball rolls, the effects follow her.
  function moved(frame, kind) {
    host.classList.toggle('moving', !!frame);
    host.classList.toggle('ball-out', kind === 'chase' && frame?.ball === 1);
    const fx = find('.room-fx'), style = frame && !frame.root.r ? rootStyle(frame.root) : null;
    if (fx) for (const key of ['translate', 'scale']) if (fx.style[key] !== (style?.[key] || '')) fx.style[key] = style?.[key] || '';
  }
  function settled() {
    movedAt = seconds();
    later();
  }
  // She stretches when she wakes up and rolls over after a few strokes in a row: not more often than a move in 20 s.
  function react(reaction, woke) {
    const now = seconds();
    if (reaction === 'pet') strokes = [...strokes.filter(at => now - at < ROLL_WINDOW), now];
    if (now - movedAt < MOVE_GAP[0] || actor.moving()) return;
    if (woke) later(.6, 'stretch');
    else if (strokes.length >= ROLL_STROKES) {
      strokes = [];
      later(REACTIONS.pet.duration / 1000 + .3, 'roll');
    }
  }
  function update(next, reaction, item) {
    const woke = asleep && !next.sleeping;
    asleep = !!next.sleeping;
    pet = next;
    // Reserve space above the ears for the speech bubble even in large breeds.
    const big = pet.big || breedInfo(pet.breed).big || 1;
    host.parentElement.style.setProperty('--growth', (4*((pet.stage || 3)-1) + 100*(big-1)) + 'cqw');
    const key = JSON.stringify([pet.items, Object.keys(pet.toys || {}).filter(k => pet.toys[k])]);
    if (key !== inventory) {
      const { home, gear } = roomItems(pet);
      find('.room-home').innerHTML = home;
      find('.room-gear').innerHTML = gear;
      find('[data-shelf]').style.display = pet.items?.includes('tree') ? 'none' : '';
      host.classList.toggle('has-gear', !!gear);
      inventory = key;
    }
    const portion = pet.hunger < 25 ? 0 : Math.min(1,pet.hunger/95);
    find('.portion').style.transform = `scale(.93,${portion})`;
    if (REACTIONS[reaction]) {
      playedToy = reaction === 'play' ? item : undefined;
      action = reaction;
      remaining = REACTIONS[action].duration;
      scheduleReset();
    }
    react(reaction, woke);
    if (surpriseNews(pet)) {
      surprisedUntil = performance.now() + SURPRISE_SHOW;
      clearTimeout(surpriseTimer);
      surpriseTimer = setTimeout(() => { try { display(); } catch (error) { options.onError(error); } }, SURPRISE_SHOW);
    }
    display();
    if (reaction === 'pet') petBurst(pet).forEach(pop);
  }
  function scheduleReset() {
    clearTimeout(timer);
    if (!action || document.hidden) return;
    until = performance.now() + remaining;
    timer = setTimeout(() => {
      action = null;
      try { display(); } catch (error) { options.onError(error); }
    }, remaining);
  }
  function localTime() {
    const now = new Date();
    updateClock(host,now);
    if (!document.hidden) clock = setTimeout(localTime,60000 - now.getSeconds()*1000 - now.getMilliseconds());
  }
  function visibility() {
    clearTimeout(clock);
    clearTimeout(timer);
    try {
      host.classList.toggle('paused', document.hidden);
      actor.pause(document.hidden);
      floor.pause(document.hidden);
      if (document.hidden) {
        if (action) remaining = Math.max(0,until-performance.now());
      } else {
        localTime();
        scheduleReset();
      }
    } catch (error) { options.onError(error); }
  }
  function destroy() {
    document.removeEventListener('visibilitychange',visibility);
    find('.live-actor')?.removeEventListener('click',tapped);
    clearTimeout(clock);
    clearTimeout(timer);
    clearTimeout(surpriseTimer);
    clearTimeout(moveTimer);
    floor.destroy();
    actor?.destroy();
    host.parentElement?.style.removeProperty('--growth');
    host.replaceChildren();
  }
  try {
    host.classList.toggle('paused', document.hidden);
    actor = mountCat(find('.live-actor'), pet, options);
    find('.live-actor').addEventListener('click',tapped);
    update(pet);
    later();
    localTime();
    document.addEventListener('visibilitychange',visibility);
    return { update, destroy };
  } catch (error) {
    destroy();
    throw error;
  }
}
