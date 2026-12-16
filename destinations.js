"use strict";

(function initDestinations() {
  const destinations = [
    {
      id: "journey", title: "Who does what in the journey?", lines: ["Who does what", "in the journey?"], colour: "#137775",
      outcome: "See who starts the work, what each participant is responsible for and how the work reaches its business outcome.",
      routes: [
        ["05", "start", "Identifies the actors, their goals and the tasks the system supports."],
        ["09", "start", "Shows the work in order, including decisions and parallel steps."],
        ["08", "support", "Shows what each person or system sends to the next participant."],
        ["12", "support", "Reveals which participants need to communicate."]
      ]
    },
    {
      id: "data", title: "What data and evidence do we rely on?", lines: ["What data and evidence", "do we rely on?"], colour: "#785b8e",
      outcome: "See which records describe an asset, deal or piece of evidence, how those records relate and where they are used.",
      routes: [
        ["06", "start", "Shows data entities, identifiers and relationships, such as an asset linked to a deal."],
        ["10", "start", "Shows the domain objects, attributes and relationships behind the design."],
        ["02", "support", "Places those concepts in the wider business and system design."],
        ["03", "support", "Shows which component handles the record and which interfaces exchange it."],
        ["07", "support", "Shows when an important record changes state during its lifecycle."]
      ]
    },
    {
      id: "handoffs", title: "What happens at a hand-off or exception?", lines: ["What happens at a", "hand-off or exception?"], colour: "#366897",
      outcome: "See who receives the work next, what can stop or redirect it and what needs to happen before it continues.",
      routes: [
        ["09", "start", "Shows the decision or exception branch and where it sends the work."],
        ["08", "start", "Shows the order of messages, responses and acknowledgements across the hand-off."],
        ["11", "start", "Shows the event or condition that allows a state transition."],
        ["07", "support", "Gives the lifecycle context for holds, corrections or reopening."],
        ["12", "support", "Shows the participants and links involved when escalating or handing work over."],
        ["14", "support", "Shows the timing conditions that can affect the route."]
      ]
    },
    {
      id: "change", title: "What will a change affect?", lines: ["What will a change", "affect?"], colour: "#9c591d",
      outcome: "Trace a proposed change from the business responsibility into the components, interfaces, data structures and runtime locations it touches.",
      routes: [
        ["02", "start", "Shows the responsibilities and dependencies affected by the change."],
        ["03", "start", "Identifies the components and interfaces that may need to change."],
        ["13", "start", "Shows which internal parts, ports and connectors are involved."],
        ["10", "support", "Identifies affected domain classes and their relationships."],
        ["04", "support", "Shows where the affected components run and which environments are involved."]
      ]
    },
    {
      id: "control", title: "Where do we place and operate controls?", lines: ["Where do we place", "and operate controls?"], colour: "#9f4d66",
      outcome: "See where a control should be enforced, who or what it depends on, and which system or trust boundaries the action crosses.",
      routes: [
        ["04", "start", "Locates runtime nodes, deployment environments and trust boundaries."],
        ["03", "start", "Identifies the components and interfaces where controls are enforced."],
        ["12", "support", "Shows which internal and external participants exchange messages."],
        ["13", "support", "Shows the internal connectors and ports through which a control is reached."],
        ["02", "support", "Connects the control back to the system responsibility it protects."]
      ]
    },
    {
      id: "acceptance", title: "What should we test and accept?", lines: ["What should we", "test and accept?"], colour: "#88631d",
      outcome: "Agree what the workflow should achieve and what evidence would demonstrate that normal, alternative and time-sensitive behaviour works.",
      routes: [
        ["05", "start", "Provides the business outcomes and actor expectations for acceptance."],
        ["09", "start", "Identifies the normal, alternative and exception routes to exercise."],
        ["11", "start", "Shows which transitions should be allowed or blocked under specific conditions."],
        ["08", "support", "Shows the message order and responses to verify."],
        ["14", "support", "Identifies relevant timing constraints or timeouts to check."],
        ["07", "support", "Shows the lifecycle states a test should reach and record."]
      ]
    }
  ];
  const network = byId("destination-network");
  const details = byId("destination-detail");
  const reset = byId("destination-reset");
  const shortcuts = byId("destination-shortcuts");
  const views = new Map(umlCatalogue.views.map((view) => [view.id, view]));
  const viewNodes = new Map();
  const destinationNodes = new Map();
  const edges = [];
  const viewOrder = umlCatalogue.views.map((view) => view.id);
  let active = null;
  let contextRef = "";

  function make(tag, text, className) {
    const node = document.createElement(tag);
    if (text) node.textContent = text;
    if (className) node.className = className;
    return node;
  }

  function title(node, text) {
    node.append(svgElement("title", {}, text));
  }

  function activateWithKeyboard(node, action) {
    node.addEventListener("click", action);
    node.addEventListener("keydown", (event) => {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
        action();
      }
    });
  }

  function viewY(id) {
    return 62 + viewOrder.indexOf(id) * 40;
  }

  function destinationY(index) {
    return 73 + index * 87;
  }

  function draw() {
    network.append(svgElement("text", {x: 25, y: 23, class: "route-column"}, "MODEL VIEWS"),
      svgElement("text", {x: 810, y: 23, class: "route-column"}, "BUSINESS DESTINATIONS"));
    destinations.forEach((destination, index) => {
      const y = destinationY(index);
      const join = 712 + index % 3 * 16;
      destination.routes.forEach(([id, tier, why], routeIndex) => {
        const from = viewY(id);
        const bend = 340 + index * 40 + routeIndex * 3;
        const path = svgElement("path", {
          d: "M245 " + from + " H" + (bend - 28) +
            " C" + (bend + 27) + " " + from + " " + (join - 100) + " " + y + " " + join + " " + y,
          stroke: destination.colour, class: "destination-route " + tier,
          "aria-hidden": "true"
        });
        title(path, views.get(id).title + " → " + destination.title + " " + why);
        network.append(path);
        edges.push({node: path, source: id, destination: destination.id});
      });
      const last = svgElement("path", {
        d: "M" + join + " " + y + " H811", stroke: destination.colour,
        class: "destination-route destination-join", "aria-hidden": "true"
      });
      network.append(last);
      edges.push({node: last, source: null, destination: destination.id});
    });

    viewOrder.forEach((id) => {
      const view = views.get(id);
      const node = svgElement("g", {
        role: "button", tabindex: "0", "aria-label": id + " " + view.title,
        "aria-pressed": "false", class: "route-card route-view", transform: "translate(24 " + viewY(id) + ")"
      });
      node.append(svgElement("rect", {x: 0, y: -15, width: 217, height: 30, rx: 5}),
        svgElement("text", {x: 10, y: 5, class: "source-number"}, id),
        svgElement("text", {x: 38, y: 5}, view.title),
        svgElement("circle", {cx: 221, cy: 0, r: 5.5}));
      activateWithKeyboard(node, () => choose("view", id));
      viewNodes.set(id, node);
      network.append(node);
    });

    destinations.forEach((destination, index) => {
      const node = svgElement("g", {
        role: "button", tabindex: "0", "aria-label": destination.title,
        "aria-pressed": "false", class: "route-card route-destination",
        transform: "translate(810 " + destinationY(index) + ")"
      });
      node.append(svgElement("rect", {x: 0, y: -28, width: 245, height: 56, rx: 9}),
        svgElement("circle", {cx: 0, cy: 0, r: 8.5, stroke: destination.colour}),
        svgElement("text", {x: 17, y: -3}, destination.lines[0]),
        svgElement("text", {x: 17, y: 16}, destination.lines[1]));
      activateWithKeyboard(node, () => choose("destination", destination.id));
      destinationNodes.set(destination.id, node);
      network.append(node);
      const shortcut = make("button", destination.title);
      shortcut.type = "button";
      shortcut.setAttribute("aria-pressed", "false");
      shortcut.addEventListener("click", () => choose("destination", destination.id));
      shortcuts.append(shortcut);
    });
  }

  function showRoutes() {
    const related = new Set(active?.type === "view"
      ? destinations.filter((destination) => destination.routes.some(([id]) => id === active.id)).map((x) => x.id)
      : []);
    const contributes = new Set(active?.type === "destination"
      ? destinations.find((destination) => destination.id === active.id).routes.map(([id]) => id)
      : []);
    edges.forEach(({node, source, destination}) => {
      const match = active?.type === "destination"
        ? destination === active.id
        : source === active?.id || (!source && related.has(destination));
      node.classList.toggle("route-active", Boolean(active && match));
      node.classList.toggle("route-muted", Boolean(active && !match));
    });
    viewNodes.forEach((node, id) => {
      const chosen = active?.type === "view" && active.id === id;
      node.setAttribute("aria-pressed", String(chosen));
      node.classList.toggle("route-related", contributes.has(id));
    });
    destinations.forEach((destination, index) => {
      const node = destinationNodes.get(destination.id);
      const chosen = active?.type === "destination" && active.id === destination.id;
      node.setAttribute("aria-pressed", String(chosen));
      node.classList.toggle("route-related", related.has(destination.id));
      shortcuts.children[index].setAttribute("aria-pressed", String(chosen));
    });
    reset.disabled = !active;
  }

  function viewLink(id, text) {
    const link = make("a", text, "destination-view-link");
    link.href = "#view-" + id + (contextRef ? "/" + contextRef : "");
    link.addEventListener("click", (event) => {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      document.dispatchEvent(new CustomEvent("calibre:open-view", {detail: id}));
    });
    return link;
  }

  function renderDetail() {
    if (!active) {
      details.replaceChildren(make("h3", "How the documents connect"),
        make("p", "Views describe the same model from different angles. Where source documents carry a shared use-case ID, follow that ID across views to connect the business task with its design, data, risks and evidence."));
      return;
    }
    const context = contextRef
      ? make("p", "Following " + contextRef + " · Opening a view carries this reference into its Drive source index.", "destination-context")
      : make("p", "Open a view to browse its sources or select a use case to follow across views.", "destination-context");
    if (active.type === "destination") {
      const destination = destinations.find((entry) => entry.id === active.id);
      const paths = make("div", "", "destination-recipes");
      for (const [tier, heading] of [["start", "Start with these views together"], ["support", "Add these views for detail"]]) {
        const group = make("section");
        const list = make("ul");
        destination.routes.filter((route) => route[1] === tier).forEach(([id, , why]) => {
          const item = make("li");
          item.append(viewLink(id, id + " · " + views.get(id).title), make("p", why));
          list.append(item);
        });
        group.append(make("h4", heading), list);
        paths.append(group);
      }
      details.replaceChildren(make("h3", destination.title), make("p", destination.outcome), context, paths);
    } else {
      const view = views.get(active.id);
      const list = make("ul", "", "destination-outcomes");
      destinations.forEach((destination) => {
        const route = destination.routes.find(([id]) => id === view.id);
        if (!route) return;
        const item = make("li");
        const button = make("button", destination.title, "destination-text-button");
        button.type = "button";
        button.addEventListener("click", () => choose("destination", destination.id));
        item.append(button, make("p", route[2]));
        list.append(item);
      });
      details.replaceChildren(make("h3", view.id + " · " + view.title), make("p", view.description),
        context, list, viewLink(view.id, "Open " + view.title));
    }
  }

  function choose(type, id) {
    active = active?.type === type && active.id === id ? null : {type, id};
    showRoutes();
    renderDetail();
  }

  reset.addEventListener("click", () => {
    active = null;
    showRoutes();
    renderDetail();
    shortcuts.children[0].focus();
  });
  document.addEventListener("calibre:case-context", (event) => {
    if (contextRef === event.detail) return;
    contextRef = event.detail;
    if (active) renderDetail();
  });
  draw();
  showRoutes();
  document.dispatchEvent(new CustomEvent("calibre:case-context-requested"));
})();
