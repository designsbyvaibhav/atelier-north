import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

/* ---------- Menu: slides from top, pushes .page down ---------- */
const root = document.documentElement;
const menu = document.getElementById('menu');
const btn = document.querySelector('.menu-btn');

function setMenu(open) {
  if (open) root.style.setProperty('--scroll-y', `${scrollY}px`); // .page shrinks around this point
  if (open) root.classList.add('menu-busy'); // phones: .page becomes a GPU layer only while the menu is in use (style.css)
  else if (matchMedia('(prefers-reduced-motion: reduce)').matches) root.classList.remove('menu-busy'); // no transition, so no transitionend
  root.classList.toggle('menu-open', open);
  btn.setAttribute('aria-expanded', String(open));
  btn.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
  menu.inert = !open;
  if (open) menu.querySelector('a').focus({ preventScroll: true });
  else btn.focus({ preventScroll: true });
}

document.querySelector('.page').addEventListener('transitionend', (e) => {
  if (e.target === e.currentTarget && e.propertyName === 'transform' && !root.classList.contains('menu-open')) root.classList.remove('menu-busy');
});
btn.addEventListener('click', () => setMenu(!root.classList.contains('menu-open')));
menu.addEventListener('click', (e) => { if (e.target.closest('a')) setMenu(false); });
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && root.classList.contains('menu-open')) setMenu(false);
});

/* ---------- Intro scroll scene ----------
   1. Text scrolls up natively (CSS sticky) while photo + other words fade; header turns black.
   2. "we" holds and turns black.  3. The statement continues from "we", word by word. */
gsap.registerPlugin(ScrollTrigger);

const BLACK = '#101010';
const textBox = document.querySelector('.intro__text');
const we = document.querySelector('.hero__title .we');
const statement = document.querySelector('.statement');
// Split our own static copy into word spans (no user input, so innerHTML is safe)
statement.innerHTML = statement.textContent.trim().split(/\s+/)
  .map((w, i) => `<span class="w${i === 0 ? ' w--ghost' : ''}">${w}</span>`).join(' ');
const words = statement.querySelectorAll('.w:not(.w--ghost)');

const phone = matchMedia('(max-width: 760px)');
const fontSize = (el) => parseFloat(getComputedStyle(el).fontSize);
const work = document.querySelector('.work');
let travel = 0; // scroll distance before the text locks
let workIn = 0, workOut = 0, workScroll = 0; // px: images slide in, then images + text slide out
function measure() {
  const lockTop = innerHeight / 2 - statement.offsetTop - statement.offsetHeight / 2; // centre the statement
  root.style.setProperty('--we-x', `${we.offsetLeft - we.parentElement.offsetLeft}px`);
  root.style.setProperty('--lock-top', `${lockTop}px`);
  travel = Math.max(0, parseFloat(getComputedStyle(textBox).marginTop) - lockTop);

  // Image 1 lands one --work-gap after the statement's longest line (offsets ignore GSAP transforms)
  const textRight = statement.offsetLeft + Math.max(...[...statement.children].map((w) => w.offsetLeft + w.offsetWidth));
  const gap = parseFloat(getComputedStyle(work).columnGap);
  const gutter = parseFloat(getComputedStyle(textBox).paddingLeft);
  const workLeft = textRight + gap;
  workIn = Math.max(0, innerWidth - workLeft);                                   // start just off-screen right
  workOut = Math.max(0, workLeft + work.scrollWidth + gutter - innerWidth);     // last image ends at the right gutter
  workScroll = workIn + workOut;
  root.style.setProperty('--work-left', `${workLeft}px`);
  root.style.setProperty('--work-scroll', `${workScroll}px`);
}
measure();
ScrollTrigger.addEventListener('refreshInit', measure);
document.fonts.ready.then(() => ScrollTrigger.refresh()); // Urbanist changes the measurements

gsap.set(words, { opacity: 0 });

// 1 + 2: while the text travels up, fade photo and words, flip header + icon (--btn) to black, "we" to black
gsap.timeline({
  defaults: { ease: 'none', duration: 1 },
  scrollTrigger: { trigger: '.intro', start: 'top top', end: () => `+=${travel}`, scrub: 0.5, invalidateOnRefresh: true },
})
  .to('.hero__media', { autoAlpha: 0 }, 0)
  .to('.hero__title .fade', { opacity: 0, duration: 0.8 }, 0)
  .to(root, { '--btn': BLACK }, 0)
  // phones: "we" also slides left to the logo's edge, where the statement starts (style.css)
  .to(we, { color: BLACK, scale: () => fontSize(statement) / fontSize(we), x: () => (phone.matches ? -we.offsetLeft + we.parentElement.offsetLeft : 0), duration: 0.5 }, 0.5);

// 3: once locked, a short hold, then the statement appears after "we"
gsap.timeline({
  defaults: { ease: 'none' },
  scrollTrigger: { trigger: '.intro', start: () => `top top-=${travel}`, end: () => `bottom bottom+=${workScroll}`, scrub: 0.5, invalidateOnRefresh: true },
})
  .to({}, { duration: 0.4 })
  .to(words, { opacity: 1, duration: 0.3, stagger: 0.12 })
  .to({}, { duration: 0.6 });

// 4: images come in from the right; once image 1 sits beside the statement, both leave left together.
// Each tween has its own scroll range so it moves 1:1 with the scroll whatever the viewport size.
const st = (from, to) => ({ trigger: '.intro', start: () => `bottom bottom+=${from()}`, end: () => `bottom bottom+=${to()}`, scrub: 0.5, invalidateOnRefresh: true });
// One tween per element: two overlapping tweens on .work (in, then out) raced after a fast scroll back up
// and could leave the row parked on the hero.
// Row: off-screen right -> final position across the whole range (same 1:1 speed as in + out)
gsap.fromTo(work, { x: () => workIn }, { x: () => -workOut, ease: 'none', scrollTrigger: st(() => workScroll, () => 0) });
// Text: still until image 1 arrives beside it, then leaves with the row
const workOutTween = gsap.fromTo(textBox, { x: 0 }, { x: () => -workOut, ease: 'none', immediateRender: false, scrollTrigger: st(() => workOut, () => 0) });

// 5: over the black studio (from when the intro uncovers the header): white header + icon, inverted menu
ScrollTrigger.create({
  trigger: '.intro', start: 'bottom top+=40', endTrigger: '.studio', end: 'bottom 105%', // as the wave clears the top row
  // a class, not --btn: the scrubbed hero timeline also writes --btn and, finishing late after a fast scroll, overwrote it
  onToggle: (s) => root.classList.toggle('on-dark', s.isActive),
});

// 5b: over the black footer (from when the trust section has slid off the header) to the end of the page
ScrollTrigger.create({
  trigger: '.trust', start: 'bottom top+=40', endTrigger: '.footer', end: 'bottom top',
  onToggle: (s) => root.classList.toggle('is-footer', s.isActive),
});

/* ---------- Team hover: pixelated colour wave (CSS does the reveal; this builds the tiles) ---------- */
const COLS = 12, ROWS = 16; // ~square tiles on a 3:4 photo (~22px on desktop)
document.querySelectorAll('.team__item').forEach((fig) => {
  const img = fig.querySelector('.team__img');
  const grid = document.createElement('div');
  grid.className = 'team__px';
  grid.setAttribute('aria-hidden', 'true');
  grid.style.cssText = `--cols:${COLS};--rows:${ROWS};--src:url("${img.src}")`;
  const tiles = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const tile = document.createElement('span');
      // delay grows to the right (and a little downwards), plus big jitter so the wave front is ragged pixels
      const d = c * 45 + r * 10 + Math.random() * 220; // same ~1s sweep with more columns
      tile.style.cssText = `--x:${(c / (COLS - 1)) * 100}%;--y:${(r / (ROWS - 1)) * 100}%;--d:${d.toFixed(0)}ms`;
      tiles.push(tile);
    }
  }
  grid.append(...tiles);
  img.after(grid);

  // Each tile's flat "pixel" colour: shrink the photo to COLS x ROWS, one pixel per tile
  const paintAverages = () => {
    const ctx = Object.assign(document.createElement('canvas'), { width: COLS, height: ROWS }).getContext('2d');
    ctx.drawImage(img, 0, 0, COLS, ROWS);
    const px = ctx.getImageData(0, 0, COLS, ROWS).data;
    tiles.forEach((t, i) => t.style.setProperty('--avg', `rgb(${px[i * 4]} ${px[i * 4 + 1]} ${px[i * 4 + 2]})`));
  };
  if (img.complete && img.naturalWidth) paintAverages();
  else img.addEventListener('load', paintAverages, { once: true });
});

/* ---------- Shift: the studio's black (on its sticky stage during the wave) pixels away bottom to top (scrubbed), revealing .shift underneath ---------- */
{
  const studio = document.querySelector('.studio');
  const stage = studio.querySelector('.studio__stage');
  const ROWS = 20, COLS = Math.round(ROWS * innerWidth / innerHeight); // ~square tiles
  const HOLD = 0.04; // how long a tile shows its white "pixel" before the studio tile is cut away
  // bottom rows first, plus jitter for a ragged front (like the hover wave)
  const T = Array.from({ length: ROWS * COLS }, (_, i) => (ROWS - 1 - Math.floor(i / COLS)) * 0.8 / ROWS + Math.random() * 0.15);
  console.assert(Math.max(...T) + HOLD < 1.05, 'shift wave must finish inside the tween');

  const px = document.createElement('div');
  px.className = 'studio__px';
  px.setAttribute('aria-hidden', 'true');
  px.style.cssText = `--cols:${COLS};--rows:${ROWS}`;
  px.append(...T.map((t) => Object.assign(document.createElement('span'), { style: `--t:${t.toFixed(3)}`, className: Math.random() < 0.1 ? 'is-accent' : '' }))); // ~10% flash orange
  stage.append(px);

  // Keep the stage only where a tile's time has not come yet: one path of rectangles.
  // On the stage, not the studio: the stage is sticky (still) during the wave, so the clip never has to
  // chase the scroll (it lagged a frame and showed white at the top when scrolling up).
  const clipStudio = (p) => {
    studio.classList.toggle('is-shifting', p > 0); // the black moves from the studio onto the stage
    const W = stage.offsetWidth, H = stage.offsetHeight;
    const x = (c) => Math.round((c * W) / COLS), y = (r) => Math.round((r * H) / ROWS); // shared, rounded edges: no hairlines
    let d = '', kept = 0;
    T.forEach((t, i) => {
      if (p >= t + HOLD) return;
      const c = i % COLS, r = Math.floor(i / COLS);
      d += `M${x(c)} ${y(r)}H${x(c + 1)}V${y(r + 1)}H${x(c)}Z`;
      kept++;
    });
    stage.style.clipPath = kept === T.length ? 'none' : kept ? `path('${d}')` : 'inset(50%)';
  };

  // from when the last portrait has left (studio bottom one screen below) until the held stage would leave
  gsap.fromTo(stage, { '--p': 0 }, {
    '--p': 1.05, ease: 'none',
    onUpdate: () => clipStudio(parseFloat(gsap.getProperty(stage, '--p'))),
    scrollTrigger: { trigger: '.studio', start: 'bottom 200%', end: 'bottom bottom', scrub: 0.5, invalidateOnRefresh: true },
  });
}

/* ---------- Services: one centred frame; each next image is revealed below its row's hairline as the line crosses it ---------- */
let card2In; // card 2's reveal: its start is where the "Services" link scrolls to
document.querySelectorAll('.service-card').forEach((card, i) => {
  if (!i) return; // image 1 fills the frame from the start
  const img = card.querySelector('.service-card__img');
  const top = () => parseFloat(getComputedStyle(img).top); // the frame's stuck top
  const tween = gsap.fromTo(img, { clipPath: 'inset(100% 0% 0% 0%)' }, {
    clipPath: 'inset(0% 0% 0% 0%)', ease: 'none',
    scrollTrigger: {
      trigger: card.querySelector('.service-card__name'), // its ::before is the hairline
      start: () => `top ${top() + img.offsetHeight}px`,   // line enters the frame's bottom edge
      end: () => `top ${top()}px`,                         // line reaches the frame's top edge
      scrub: true, invalidateOnRefresh: true,              // no smoothing: the seam must sit on the line
    },
  });
  if (i === 1) card2In = tween.scrollTrigger;
});

/* ---------- In-page navigation ---------- */
const page = document.querySelector('.page');
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
const smoothTo = (top) => scrollTo({ top, behavior: reduceMotion.matches ? 'auto' : 'smooth' });

// Run fn once the menu has finished closing (or now, if it is closed or there is no transition)
function afterMenuClose(fn) {
  if (!root.classList.contains('menu-open') || reduceMotion.matches) return fn();
  page.addEventListener('transitionend', function done(ev) {
    if (ev.target !== page || ev.propertyName !== 'transform') return;
    page.removeEventListener('transitionend', done);
    fn();
  });
}

// "Projects": close the menu, then scroll to where the text attaches to image 1
// Menu and footer links. In the menu, the bubbling menu handler closes the menu first.
const onLinks = (href, fn) => document.querySelectorAll(`a[href="${href}"]`).forEach((a) => a.addEventListener('click', (e) => {
  e.preventDefault();
  afterMenuClose(fn);
}));
onLinks('#projects', () => smoothTo(workOutTween.scrollTrigger.start));
onLinks('#top', () => smoothTo(0));
// "Services": card 1 in the frame, card 2's line just reaching the frame's bottom edge (about to come in)
// Phones stack the cards (style.css), so there: card 1's hairline just below the header
onLinks('#services', () => {
  if (!phone.matches) return smoothTo(card2In.start);
  const name = document.querySelector('.service-card__name');
  smoothTo(name.getBoundingClientRect().top + scrollY - document.querySelector('.header').offsetHeight);
});
// "Contact": the footer, fully revealed at the very end of the page. Not the native jump: #contact sits in the footer's
// sticky stage, and scrolling the browser to it shifted the stage and left white below the footer.
onLinks('#contact', () => smoothTo(document.documentElement.scrollHeight - innerHeight));

// "Studio": close the menu, then scroll so the first two portraits (staggered 25vh) are centred below the header
onLinks('#studio', () => {
  const [a, b] = document.querySelectorAll('.team__item');
  const top = a.getBoundingClientRect().top, bottom = b.getBoundingClientRect().bottom;
  const header = document.querySelector('.header').offsetHeight;
  smoothTo(top + scrollY - header - Math.max(0, (innerHeight - header - (bottom - top)) / 2));
});

// Logo: on the hero (photo still showing) reload the page; anywhere else scroll back to the top
document.querySelector('.logo').addEventListener('click', (e) => {
  e.preventDefault();
  const onHero = scrollY < travel;
  afterMenuClose(() => {
    if (!onHero) return smoothTo(0);
    scrollTo(0, 0); // so the reload does not restore a mid-hero position
    location.reload();
  });
  if (root.classList.contains('menu-open')) setMenu(false);
});

// ---------- Trust reel: every 3s each photo moves one column left; the leftmost leaves and re-enters from the right ----------
{
  const items = [...document.querySelectorAll('.trust__reel li')];
  const n = items.length;
  let off = 0, timer;
  const place = () => items.forEach((li, k) => {
    const s = (((k - off) % n) + n) % n;   // 0-3 columns, 4 waiting right, 5 just left
    const slot = s === n - 1 ? -1 : Math.min(s, 4);
    li.classList.toggle('is-wrap', s === 4);
    li.style.setProperty('--s', slot);
    li.style.setProperty('--d', Math.abs(slot) % 2);
  });
  const sync = () => {
    clearInterval(timer);
    if (!reduceMotion.matches) timer = setInterval(() => { off++; place(); }, 3000);
  };
  place();
  sync();
  reduceMotion.addEventListener('change', sync);
}
