"use strict";

// Approximate sunrise and sunset at Sarasota city center.
// NOAA Global Monitoring Laboratory, https://gml.noaa.gov/grad/solcalc/solareqns.PDF
function daylight(date) {
  const { sin, cos, acos, tan, PI, round } = Math;
  const rad = PI / 180;
  const lat = 27.34 * rad;
  const lon = -82.54;
  // Use UTC for day-of-year arithmetic and localize only the output.
  const midnight = Date.parse(date + "T00:00:00Z");
  const year = new Date(midnight).getUTCFullYear();
  const jan = Date.UTC(year, 0, 1);
  const g = 2 * PI * (midnight - jan) / (Date.UTC(year + 1, 0, 1) - jan);
  const equation = 229.18 * (0.000075 + 0.001868 * cos(g) - 0.032077 * sin(g)
    - 0.014615 * cos(2 * g) - 0.040849 * sin(2 * g));
  const decl = 0.006918 - 0.399912 * cos(g) + 0.070257 * sin(g)
    - 0.006758 * cos(2 * g) + 0.000907 * sin(2 * g)
    - 0.002697 * cos(3 * g) + 0.00148 * sin(3 * g);
  const angle = acos(cos(90.833 * rad) / (cos(lat) * cos(decl)) - tan(lat) * tan(decl)) / rad;
  const noon = 720 - 4 * lon - equation;
  const rise = round(noon - 4 * angle);
  const set = round(noon + 4 * angle);
  const at = minutes => new Date(midnight + minutes * 60000);
  return { rise: at(rise), set: at(set), minutes: set - rise };
}

function setupDaylight() {
  const byId = id => document.getElementById(id);
  const zone = { timeZone: "America/New_York" };
  const clock = new Intl.DateTimeFormat("en-US", { ...zone, timeStyle: "short" });
  const displayDate = new Intl.DateTimeFormat("en-US", { ...zone, dateStyle: "medium" });
  const dayFormat = new Intl.DateTimeFormat("sv-SE", zone);
  const today = () => dayFormat.format(new Date());
  const field = byId("date");
  const card = byId("daylight");
  const dialog = byId("calendar");
  let selected;
  let followsToday;

  function show(date) {
    selected = date;
    followsToday = date === today();
    const { rise, set, minutes } = daylight(date);
    byId("chosen").textContent = followsToday ? "Today" : displayDate.format(rise);
    byId("rise").textContent = byId("sunrise").textContent = clock.format(rise);
    byId("set").textContent = byId("sunset").textContent = clock.format(set);
    byId("hours").textContent = Math.floor(minutes / 60) + "h " + minutes % 60 + "m";
    byId("prev").disabled = date === field.min;
    byId("next").disabled = date === field.max;
    if (field.value !== date) field.value = date;

    // Longer days have a wider, higher arc. The diagram is illustrative.
    const halfWidth = minutes / 5;
    const peak = 38 - (minutes - 620) * 0.13;
    const path = "M" + (200 - halfWidth) + " 143 Q200 " + (2 * peak - 143)
      + " " + (200 + halfWidth) + " 143";
    byId("curve").setAttribute("d", path);
    byId("under").setAttribute("d", path + "Z");
    byId("east").setAttribute("cx", 200 - halfWidth);
    byId("west").setAttribute("cx", 200 + halfWidth);
  }

  function refresh() {
    const now = today();
    if (followsToday && now !== selected) show(now);
    else if (!followsToday && now === selected) show(selected);
  }

  function move(days) {
    const day = Date.parse(selected + "T00:00:00Z") + days * 86400000;
    show(new Date(day).toISOString().slice(0, 10));
  }

  field.onchange = () => {
    if (field.validity.valid) show(field.value);
    else field.reportValidity();
  };
  byId("prev").onclick = () => move(-1);
  byId("next").onclick = () => move(1);
  byId("today").onclick = () => show(today());
  card.onclick = () => {
    refresh();
    field.value = selected;
    dialog.showModal();
  };
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  };
  show(today());
  card.hidden = false;
  setInterval(refresh, 60000);
  document.addEventListener("visibilitychange", refresh);
}

if (typeof document !== "undefined") setupDaylight();
if (typeof module !== "undefined") module.exports = daylight;
