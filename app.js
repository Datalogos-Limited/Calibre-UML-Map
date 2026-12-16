"use strict";

const byId = (id) => document.getElementById(id);
const svg = byId("network");
const search = byId("search");
const role = byId("role");
const activity = byId("activity");
const results = byId("results");
const detailsTitle = byId("details-title");
const stationContent = byId("station-content");
const mapScroll = byId("map-scroll");
const routes = [
  ["M140 327 V231 L85 173 V86 H366", "M85 173 H360"],
  ["M339 327 V412 L274 477 H200"],
  ["M538 327 V240 L464 166 V75 H756", "M464 166 H784"],
  ["M737 327 V398 L673 462 H518", "M673 462 V535 H582"],
  ["M936 327 V203 L892 159 V65 H1227", "M892 159 H1227"],
  ["M1135 327 V396 L1065 466 H927"],
  ["M42 327 V555 L97 610 H1225"]
];
const stationNodes = new Map();
const interchangeNodes = [];
let selected = null;
let mapView = null;
let mapRef = "";
let zoom = 100;

function svgElement(tag, attrs, content) {
  const node = document.createElementNS("http://www.w3.org/2000/svg", tag);
  Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
  if (content) node.textContent = content;
  return node;
}

function linkToDrive(href, label, className) {
  const link = document.createElement("a");
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = label;
  if (className) link.className = className;
  return link;
}

function addOption(select, value, label) {
  select.add(new Option(label, value));
}

function normalise(value) {
  return value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();
}

function setFilters() {
  const terms = normalise(search.value).split(" ").filter(Boolean);
  const visible = library.stations.filter((station) => {
    const text = normalise([station.id, station.title, station.role, library.stages[station.stage][0],
      ...(mapView?.id === "05"
        ? station.tasks.flatMap((task) => [task.ref, task.title, ...task.steps.flatMap((step) => [step.ref, step.title])])
        : stationSources(station.id).flatMap((item) => [item.ref, item.title]))
    ].join(" "));
    return (!role.value || role.value === station.id || (role.value === "UC-10" && station.id === "UC-19")) &&
      (!activity.value || Number(activity.value) === station.stage) &&
      terms.every((term) => text.includes(term));
  });
  const visibleIds = new Set(visible.map((station) => station.id));
  stationNodes.forEach((node, id) => node.classList.toggle("dim", !visibleIds.has(id)));
  interchangeNodes.forEach((node, index) => {
    node.classList.toggle("active", activity.value !== "" && Number(activity.value) === index);
    node.setAttribute("aria-pressed", String(activity.value !== "" && Number(activity.value) === index));
  });
  byId("match-count").textContent = (visible.length === 1 ? "1 station" : visible.length + " stations") +
    (visible.length === library.stations.length ? "" : (visible.length === 1 ? " matches your filters" : " match your filters"));
  results.replaceChildren(...visible.map((station) => {
    const item = document.createElement("li");
    const button = document.createElement("button");
    button.textContent = station.id + " · " + station.title;
    if (selected === station.id) button.setAttribute("aria-current", "true");
    button.addEventListener("click", () => activateStation(station.id));
    item.append(button);
    return item;
  }));
  if (!visible.length) {
    const item = document.createElement("li");
    item.textContent = "No stations match. Clear or change the filters.";
    results.append(item);
  }
  if (terms.length || role.value || activity.value) byId("station-index").open = true;
}

function stationHref(id) {
  return mapView?.id === "05" ? "#" + id.toLowerCase() : "#view-" + (mapView?.id ?? "02") + "/" + id;
}

function stationSources(ref) {
  return (mapView?.items ?? []).filter((item) => item.ref === ref || item.ref.startsWith(ref + "."));
}

function workflowList(station) {
  const list = document.createElement("ol");
  list.className = "workflow-list";
  station.tasks.forEach((task) => {
    const item = document.createElement("li");
    const link = linkToDrive(task.href, task.title);
    link.title = task.linkText;
    if (task.linkText === "Open activity diagram in Drive") link.append(" · activity diagram");
    if (task.linkText === "Open use-case register") {
      link.append(" · register");
      link.setAttribute("aria-label", task.title + " — open the use-case register");
    }
    const ref = document.createElement("span");
    ref.className = "ref";
    ref.textContent = task.ref;
    link.prepend(ref);
    item.append(link);
    if (task.steps.length) {
      const nested = document.createElement("details");
      nested.className = "steps";
      const summary = document.createElement("summary");
      summary.textContent = "Explore " + task.steps.length + " task steps";
      const stepList = document.createElement("ol");
      task.steps.forEach((step) => {
        const row = document.createElement("li");
        row.append(linkToDrive(step.href, step.ref + " · " + step.title));
        stepList.append(row);
      });
      nested.append(summary, stepList);
      item.append(nested);
    }
    list.append(item);
  });
  return list;
}

function modelSourceList(station) {
  let ref = mapRef;
  let items = stationSources(ref);
  while (!items.length && ref.includes(".")) {
    ref = ref.slice(0, ref.lastIndexOf("."));
    items = stationSources(ref);
  }
  const label = document.createElement("p");
  label.className = "station-source-note";
  if (!items.length) {
    label.textContent = "This station has no matches in the index. Open the view folder in Drive to browse the full collection.";
    return [label];
  }
  label.textContent = ref === mapRef
    ? (items.length === 1 ? "1 indexed source" : items.length + " indexed sources")
    : "Showing " + ref + " sources for " + mapRef + ".";
  const list = document.createElement("ul");
  list.className = "workflow-list";
  items.forEach((entry) => {
    const item = document.createElement("li");
    const link = linkToDrive(entry.url, entry.title);
    const type = document.createElement("span");
    type.className = "ref";
    type.textContent = entry.ref + " · " + entry.kind;
    link.prepend(type);
    item.append(link);
    list.append(item);
  });
  return [label, list];
}

function renderStation() {
  const station = library.stations.find((entry) => entry.id === selected);
  const useCases = mapView.id === "05";
  if (!station) {
    byId("station-ref").textContent = mapView.title.toUpperCase();
    detailsTitle.textContent = "Choose a station";
    byId("station-info").textContent = useCases
      ? "Select a station to open its workflow specifications."
      : "Select a station to open its " + mapView.title + " sources in Drive.";
    stationContent.replaceChildren();
    return;
  }
  byId("station-ref").textContent = mapRef + " · " + mapView.title;
  detailsTitle.textContent = station.title;
  byId("station-info").textContent = library.stages[station.stage][0];
  const follow = document.createElement("button");
  follow.type = "button";
  follow.id = "follow-case";
  follow.textContent = "Follow " + mapRef + " across views";
  follow.addEventListener("click", () => {
    document.dispatchEvent(new CustomEvent("calibre:follow-case", {detail: mapRef}));
  });
  const folder = linkToDrive(useCases ? station.href : mapView.url,
    useCases ? "Open use-case folder in Drive" : "Open " + mapView.title + " folder", "source-link");
  const entries = useCases ? [workflowList(station)] : modelSourceList(station);
  stationContent.replaceChildren(folder, follow, ...entries);
}

function activateStation(id) {
  document.dispatchEvent(new CustomEvent("calibre:station-selected", {detail: id}));
  detailsTitle.focus();
}

function configureMap(view, ref) {
  if (mapView?.id !== view.id) search.value = "";
  mapView = view;
  mapRef = ref;
  selected = ref.slice(0, 5) || null;
  const useCases = view.id === "05";
  byId("map-heading").textContent = useCases ? "Transaction map" : view.title + " map";
  byId("network-title").textContent = "Calibre MAP · " + view.title + " Tube map";
  byId("network-desc").textContent = "Nineteen selectable use-case stations. Use Tab and Enter to open sources for the " + view.title + ".";
  byId("map-search-label").textContent = useCases ? "Find a use case or task" : "Find a station or source";
  search.placeholder = useCases ? "Search UC-01, approve offer…" : "Search a case, role or source title…";
  byId("missing-key").hidden = useCases;
  stationNodes.forEach((node, id) => {
    const station = library.stations.find((entry) => entry.id === id);
    const count = stationSources(id).length;
    node.setAttribute("href", stationHref(id));
    node.setAttribute("aria-label", id + " · " + station.role +
      (useCases ? "" : " · " + count + (count === 1 ? " indexed source" : " indexed sources")));
    node.classList.toggle("no-sources", !useCases && count === 0);
    node.classList.toggle("selected", selected === id);
    if (selected === id) node.setAttribute("aria-current", "location");
    else node.removeAttribute("aria-current");
  });
  renderStation();
  setFilters();
}

function drawMap() {
  routes.forEach((segments, index) => {
    segments.forEach((d) => svg.append(svgElement("path", {
      d, class: "track s" + index + (index === 6 ? " dashed" : ""), "aria-hidden": "true"
    })));
  });
  svg.append(svgElement("path", {d: "M42 327 H1238", class: "track trunk", "aria-hidden": "true"}));
  library.stages.slice(0, 6).forEach(([title, x], index) => {
    const label = title.includes(" & ") ? title.split(" & ") : [title];
    const node = svgElement("g", {
      class: "interchange", role: "button", tabindex: "0",
      "aria-label": "Filter by " + title, "aria-pressed": "false", transform: "translate(" + x + " 327)"
    });
    const top = index % 2 === 1;
    node.append(svgElement("circle", {r: 14}));
    const legend = svgElement("text", {y: top ? -47 : 44, "text-anchor": "middle", "aria-hidden": "true"});
    legend.append(svgElement("tspan", {x: 0}, label[0] + (label.length > 1 ? " &" : "")));
    if (label.length > 1) legend.append(svgElement("tspan", {x: 0, dy: 20}, label[1]));
    node.append(legend);
    const toggle = () => {
      activity.value = activity.value === String(index) ? "" : String(index);
      setFilters();
    };
    node.addEventListener("click", toggle);
    node.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        toggle();
      }
    });
    interchangeNodes.push(node);
    svg.append(node);
  });
  library.stations.forEach((station) => {
    const node = svgElement("a", {
      class: "station s" + station.stage, href: stationHref(station.id),
      "aria-label": station.id + " · " + station.role, transform: "translate(" + station.x + " " + station.y + ")"
    });
    node.append(svgElement("circle", {r: 18, class: "halo"}));
    node.append(svgElement("circle", {r: 8.5}));
    node.append(svgElement("text", {x: 16, y: -12, class: "code"}, station.id));
    node.append(svgElement("text", {x: 16, y: 26}, station.title));
    node.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      activateStation(station.id);
    });
    svg.append(node);
    stationNodes.set(station.id, node);
  });
}

function setZoom(value) {
  const oldWidth = svg.getBoundingClientRect().width;
  const centre = oldWidth ? (mapScroll.scrollLeft + mapScroll.clientWidth / 2) / oldWidth : 0.5;
  zoom = Math.min(175, Math.max(100, value));
  svg.style.width = "max(" + zoom + "%, " + (48 * zoom / 100) + "rem)";
  mapScroll.scrollLeft = centre * svg.getBoundingClientRect().width - mapScroll.clientWidth / 2;
  byId("zoom-reset").textContent = zoom + "%";
  byId("zoom-out").disabled = zoom === 100;
  byId("zoom-in").disabled = zoom === 175;
}

library.stations.filter((station) => station.id !== "UC-19")
  .sort((a, b) => a.role.localeCompare(b.role))
  .forEach((station) => addOption(role, station.id, station.role));
library.stages.forEach(([title], index) => addOption(activity, String(index), title));
byId("filters").addEventListener("submit", (event) => event.preventDefault());
byId("filters").addEventListener("reset", () => requestAnimationFrame(setFilters));
search.addEventListener("input", setFilters);
role.addEventListener("change", setFilters);
activity.addEventListener("change", setFilters);
byId("zoom-out").addEventListener("click", () => setZoom(zoom - 25));
byId("zoom-in").addEventListener("click", () => setZoom(zoom + 25));
byId("zoom-reset").addEventListener("click", () => setZoom(100));
drawMap();
setZoom(100);
