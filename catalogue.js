"use strict";

(function initCatalogue() {
  const groupsContainer = byId("view-groups");
  const sources = byId("view-documents");
  const caseSelect = byId("source-case");
  const query = byId("source-query");
  const viewHeading = byId("view-heading");
  const relatedViews = byId("related-views");
  const directoryLinks = new Map();
  const views = new Map(umlCatalogue.views.map((view) => [view.id, view]));
  const references = new Set(library.stations.map((station) => station.id));
  let currentView = "02";
  let currentRef = "";

  function element(tag, content, className) {
    const node = document.createElement(tag);
    if (content) node.textContent = content;
    if (className) node.className = className;
    return node;
  }

  function linkHash(viewId, ref) {
    return "#view-" + viewId + (ref ? "/" + ref : "");
  }

  function caseRef(value) {
    const match = value.trim().toUpperCase().match(/^UC[ ‑–—-]?(\d{2}(?:\.\d{2})*)$/);
    return match && references.has("UC-" + match[1].slice(0, 2)) ? "UC-" + match[1] : "";
  }

  function shareRef() {
    return caseRef(query.value) || caseSelect.value || currentRef;
  }

  function viewLink(viewId, label, className, refForLink) {
    const link = element("a", label, className);
    link.href = linkHash(viewId, refForLink ? shareRef() : "");
    link.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      openView(viewId, shareRef(), {push: true, focus: true});
    });
    return link;
  }

  function renderDirectory() {
    umlCatalogue.groups.forEach((group) => {
      const section = element("section", "", "view-group");
      const list = element("ul");
      group.views.forEach((id) => {
        const view = views.get(id);
        const item = element("li");
        const link = viewLink(id, view.title, "view-choice", true);
        link.prepend(element("span", view.id, "view-number"));
        directoryLinks.set(id, link);
        item.append(link);
        list.append(item);
      });
      section.append(element("h3", group.title), list);
      groupsContainer.append(section);
    });
  }

  function filteredItems(items, ref, terms) {
    return items.filter((item) => {
      const inCase = !ref || item.ref === ref || item.ref.startsWith(ref + ".");
      const text = normalise(item.title + " " + item.ref);
      return inCase && terms.every((term) => text.includes(term));
    });
  }

  function showSources() {
    const view = views.get(currentView);
    const exactRef = caseRef(query.value);
    const terms = exactRef ? [] : normalise(query.value).split(" ").filter(Boolean);
    const ref = exactRef || caseSelect.value;
    let ancestor = ref;
    let matches = filteredItems(view.items, ref, terms);
    while (!matches.length && exactRef && ancestor.includes(".")) {
      ancestor = ancestor.slice(0, ancestor.lastIndexOf("."));
      matches = view.items.filter((item) => item.ref === ancestor);
    }
    if (matches.length && exactRef && ancestor !== exactRef) {
      byId("source-status").textContent = "Showing " + ancestor + " parent sources for " + exactRef + ".";
    } else {
      const count = matches.length === 1 ? "1 indexed source" : matches.length + " indexed sources";
      byId("source-status").textContent = count + (ref ? " for " + ref : "") + ".";
    }
    sources.replaceChildren(...matches.map((item) => {
      const row = element("li");
      const link = linkToDrive(item.url, "");
      link.append(element("span", item.ref || view.id, "doc-ref"),
        element("span", item.title, "doc-title"), element("span", item.kind, "doc-kind"));
      row.append(link);
      return row;
    }));
    if (!matches.length) {
      sources.append(element("li", "No indexed source matches here. Try the parent use case or open the view folder in Drive.", "source-empty"));
    }
    const crossRef = exactRef || caseSelect.value;
    relatedViews.hidden = !crossRef;
    const links = [...views.values()].filter((candidate) => candidate.id !== currentView);
    relatedViews.replaceChildren(element("strong", "Follow " + (crossRef || "this use case") + " in"),
      ...links.map((candidate) => viewLink(candidate.id, candidate.title, "", true)));
    directoryLinks.forEach((link, id) => { link.href = linkHash(id, crossRef); });
    document.dispatchEvent(new CustomEvent("calibre:case-context", {detail: crossRef}));
  }

  function openView(id, ref, options = {}) {
    const view = views.get(id);
    currentView = id;
    currentRef = ref;
    const target = linkHash(id, ref);
    if (options.push && window.location.hash !== target) history.pushState(null, "", target);
    byId("view-ref").textContent = "DRIVE FOLDER " + id;
    viewHeading.textContent = view.title;
    byId("view-description").textContent = view.description;
    byId("view-folder").href = view.url;
    byId("model-map").hidden = false;
    configureMap(view, ref);
    directoryLinks.forEach((link, linkId) => {
      if (id === linkId) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    caseSelect.value = ref.slice(0, 5);
    query.value = ref.includes(".") ? ref : "";
    showSources();
    if (options.focus) viewHeading.focus();
  }

  function syncLocation() {
    const hash = window.location.hash.slice(1);
    const parts = hash.match(/^view-(0[2-9]|1[0-4])(?:\/(UC-\d{2}(?:\.\d{2})*))?$/i);
    if (parts) {
      openView(parts[1], caseRef(parts[2] || ""));
    } else if (caseRef(hash)) {
      openView("05", caseRef(hash));
    } else if (hash !== "view-heading") {
      openView("02", "");
    }
  }

  function filterChanged() {
    currentRef = "";
    showSources();
    const ref = shareRef();
    if (ref !== mapRef) configureMap(views.get(currentView), ref);
    if (/^#view-/.test(window.location.hash)) history.replaceState(null, "", linkHash(currentView, ref));
  }

  renderDirectory();
  library.stations.forEach((station) => addOption(caseSelect, station.id, station.id + " · " + station.title));
  query.addEventListener("input", filterChanged);
  caseSelect.addEventListener("change", () => {
    if (caseRef(query.value)) query.value = "";
    filterChanged();
  });
  window.addEventListener("popstate", syncLocation);
  window.addEventListener("hashchange", syncLocation);
  document.addEventListener("calibre:open-view", (event) => {
    const id = event.detail;
    if (views.has(id)) openView(id, shareRef(), {push: true, focus: true});
  });
  document.addEventListener("calibre:case-context-requested", () => {
    document.dispatchEvent(new CustomEvent("calibre:case-context", {detail: shareRef()}));
  });
  document.addEventListener("calibre:station-selected", (event) => {
    const ref = caseRef(event.detail);
    const target = stationHref(ref);
    if (window.location.hash !== target) history.pushState(null, "", target);
    openView(currentView, ref);
  });
  document.addEventListener("calibre:follow-case", (event) => {
    const ref = caseRef(event.detail);
    openView(currentView, ref, {push: true});
    byId("source-heading").focus();
  });
  byId("source-heading").setAttribute("tabindex", "-1");
  syncLocation();
})();
