// Uitschuifmenu voor telefoon en tablet.
const knop = document.querySelector(".kop__hamburger");
const lade = document.getElementById("lade");
if (knop && lade) {
  const zet = (open) => { lade.hidden = !open; knop.setAttribute("aria-expanded", open); document.body.classList.toggle("lade-open", open); };
  knop.addEventListener("click", () => zet(true));
  lade.querySelectorAll("[data-sluit]").forEach((el) => el.addEventListener("click", () => zet(false)));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") zet(false); });
}
