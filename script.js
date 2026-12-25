const $ = id => document.getElementById(id);
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const envelope = $('envelope'), welcome = $('welcome'), invitation = $('invitation');
let timers = [], state = 'closed';

function showInvitation() {
  if (state === 'open') return;
  state = 'open';
  timers.forEach(clearTimeout);
  // cross-fade: the invitation appears underneath while the envelope screen fades out
  welcome.classList.add('leaving');
  setTimeout(() => { welcome.hidden = true; }, reduced ? 0 : 600);
  invitation.hidden = false;
  window.scrollTo(0, 0);
  $('invTitle').focus({ preventScroll: true });
  Petals.reset();
  Petals.shower(24);
  setTimeout(Petals.seed, 750);                             // after the page has risen into place
  reveal();
}

function open() {
  if (state === 'open') return;
  if (state === 'opening') return showInvitation();          // second tap skips
  if (reduced) return showInvitation();
  state = 'opening';
  $('openInvite').textContent = 'Skip ›';
  const step = (ms, fn) => timers.push(setTimeout(fn, ms));
  const add = c => () => envelope.classList.add(c);
  envelope.removeAttribute('data-ledge');                   // its petals tumble off
  add('s1')();                                              // seal breaks
  step(250, add('s2'));                                     // flap lifts
  step(950, () => { add('s3')();}); // card slides out of pocket
  step(1850, add('s4'));                                    // card comes forward
  step(3000, showInvitation);
}
$('openInvite').addEventListener('click', open);
envelope.addEventListener('click', open);
envelope.addEventListener('keydown', e => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); }
});

function reveal() {
  if (reduced || !('IntersectionObserver' in window)) return;
  document.documentElement.classList.add('js-reveal');
  const io = new IntersectionObserver(list => list.forEach(e => {
    if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); }
  }), { threshold: .12 });
  document.querySelectorAll('.reveal').forEach(el => io.observe(el));
}

// 28 December 2026, 8:30 AM India time
const wedding = Date.parse('2026-12-28T08:30:00+05:30');
const dayEnds = Date.parse('2026-12-29T00:00:00+05:30');
function tick() {
  const now = Date.now();
  if (now >= wedding) {
    $('countTitle').textContent = now < dayEnds ? 'आज शुभविवाह! Today is the day' : 'Thank you for your blessings';
    $('units').hidden = true;
    return;
  }
  let left = wedding - now;
  for (const [id, ms] of [['days', 864e5], ['hours', 36e5], ['minutes', 6e4], ['seconds', 1e3]]) {
    $(id).textContent = String(Math.floor(left / ms)).padStart(2, '0');
    left %= ms;
  }
}
tick(); setInterval(tick, 1000);

$('viewCard').addEventListener('click', () => $('cardView').showModal());
$('cardView').addEventListener('click', e => { if (e.target === $('cardView')) $('cardView').close(); });
