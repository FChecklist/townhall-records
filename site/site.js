/* Small helpers: the Dark / Light button and the menu button on phones. No network requests, nothing is sent anywhere. */
(function () {
  var d = document.documentElement;
  var btn = document.getElementById("themebtn");
  function isDark() {
    var a = d.getAttribute("data-theme");
    if (a === "dark") return true;
    if (a === "light") return false;
    return !!(window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches);
  }
  function paint() {
    if (!btn) return;
    var dark = isDark();
    btn.setAttribute("aria-pressed", dark ? "true" : "false");
    btn.querySelector("span").textContent = dark ? "Light" : "Dark";
    btn.setAttribute("aria-label", dark ? "Switch to light colours" : "Switch to dark colours");
  }
  if (btn) {
    btn.addEventListener("click", function () {
      var next = isDark() ? "light" : "dark";
      d.setAttribute("data-theme", next);
      try { localStorage.setItem("th-theme", next); } catch (e) { /* storage blocked: applies to this visit only */ }
      paint();
    });
    paint();
  }
  var menu = document.getElementById("menubtn"), nav = document.getElementById("mainnav");
  if (menu && nav) {
    menu.addEventListener("click", function () {
      var open = nav.classList.toggle("open");
      menu.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
})();
