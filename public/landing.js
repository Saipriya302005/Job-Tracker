document.head.insertAdjacentHTML("beforeend", `<style>
  html { scroll-behavior: smooth; }
  .full { margin: 0 -24px; padding: 70px 24px; text-align: center; }
  .hero { margin-top: -24px; min-height: 90vh; display: flex; flex-direction: column; justify-content: center; align-items: center; color: #fff;
          background: radial-gradient(circle at 50% 20%, #2563eb, #0a1230 70%); }
  .full h2 { font-size: clamp(30px, 6vw, 56px); margin: 0 0 12px; }
  .full a { display: inline-block; margin-top: 20px; padding: 14px 30px; border-radius: 30px; background: #38bdf8; color: #0a1230; font-weight: 700; text-decoration: none; }
  .light { background: #fff; color: #111827; }
  .dark { background: #000; color: #facc15; border-radius: 50% 50% 0 0 / 70px 70px 0 0; padding-top: 100px; }
  .grid { display: flex; flex-wrap: wrap; justify-content: center; gap: 16px; margin-top: 30px; }
  .tile { width: 210px; padding: 24px; border-radius: 20px; background: #f1f5f9; color: #111827; font-size: 40px; }
  .tile p { font-size: 15px; margin: 8px 0 0; }
  .reveal { opacity: 0; transform: translateY(50px); transition: .8s; }
  .reveal.on { opacity: 1; transform: none; }
  .box { padding: 40px 0; }
  @media (prefers-reduced-motion: reduce) { .reveal { opacity: 1; transform: none; transition: none; } }
</style>`);

const tile = (icon, text) => `<div class="tile reveal">${icon}<p>${text}</p></div>`;

document.body.insertAdjacentHTML("afterbegin", `
  <section class="full hero land">
    <h2>Your job hunt,<br>in one place</h2>
    <p>Track every application from applied to offer.</p>
    <a href="#authView">Get started</a>
    <p>Scroll down ⌄</p>
  </section>`);

document.body.insertAdjacentHTML("beforeend", `
  <section class="full light land">
    <h2 class="reveal">What can you do?</h2>
    <div class="grid">
      ${tile("📝", "Save every job you apply to")}
      ${tile("🔍", "Search and filter quickly")}
      ${tile("📊", "See counts for each status")}
    </div>
  </section>
  <section class="full dark land">
    <h2 class="reveal">From applied to offer</h2>
    <div class="grid">
      ${tile("📨", "Applied")}
      ${tile("🎤", "Interview")}
      ${tile("🏆", "Offer")}
    </div>
    <a href="#authView">Start tracking</a>
  </section>`);

const watcher = new IntersectionObserver(items =>
  items.forEach(i => i.target.classList.toggle("on", i.isIntersecting)));
document.querySelectorAll(".reveal").forEach(el => watcher.observe(el));

// Login ayyaka landing sections daachestundi
function toggleLanding() {
  const loggedIn = !!localStorage.getItem("token");
  document.querySelectorAll(".land").forEach(el => el.style.display = loggedIn ? "none" : "");
}
const oldShow = show;
show = () => { oldShow(); toggleLanding(); };
toggleLanding();
