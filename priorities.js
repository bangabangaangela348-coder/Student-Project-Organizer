"use strict";

/* =========================================================
   priorities.js — WBS D1–D10: urgent tasks, upcoming deadlines,
   task details & delete
   ========================================================= */

// This module manages the priority page, including urgent tasks,
// upcoming deadlines, task details, and deleting activities.

const Priorities = (() => {

  // Stores the selected filter. The default filter is urgent tasks.
  let filter = "urgent"; // urgent | upcoming | all

  // Stores the IDs of activities whose details are currently open.
  const opened = new Set();

  // Gets all activities that are not yet completed.
  function pendingItems() {
    const d = Store.data();
    return d.activities

      // Gets the activity, its deadline status, and its subject.
      .map(a => ({ a, s: deadlineStatus(a), subject: d.subjects.find(x => x.id === a.subjectId) }))

      // Removes activities that are already completed.
      .filter(x => x.s.key !== "completed")

      // Arranges activities according to their priority.
      .sort(byPriority);
  }

  // Changes the selected filter and refreshes the priority list.
  function setFilter(f) { filter = f; render(); }

  // Creates an activity card showing its priority and details.
  function card(x, i) {
    const { a, s, subject } = x;

    // Checks if the activity details are currently expanded.
    const open = opened.has(a.id);

    return `
      <div class="task-item ${s.urgent ? "is-urgent" : ""}" data-id="${a.id}">
        <div class="task-header">
          <div>
            ${i === 0 ? '<span class="rank-tag">#1 PRIORITY</span>' : ""}
            <span class="task-title">${esc(a.title)}</span>
            ${s.urgent ? `<span class="urgent-flag">🔥 ${s.key === "overdue" ? "Action needed" : "Prioritize"}</span>` : ""}
          </div>
          <div class="task-actions">
            <button class="btn-sm" data-act="done">Mark done</button>
            <button class="btn-sm del" data-act="delete">Delete</button>
          </div>
        </div>
        <div class="task-meta">
          <span>Subject: <strong>${esc(subject ? subject.name : "—")}</strong></span><span>•</span>
          <span>${a.deadline ? `Deadline: <strong>${esc(fmtDate(a.deadline))}</strong> (${esc(s.note)})` : esc(s.note)}</span>
          <span class="badge badge-${s.key}">${esc(s.label)}</span>
        </div>

        <!-- Button for showing or hiding activity details. -->
        <button class="link-btn" data-act="details" style="margin-top:10px">${open ? "Hide details" : "View details"}</button>

        <!-- Displays the activity description when expanded. -->
        ${open ? `<div class="task-desc">${a.desc ? esc(a.desc) : "No description provided."}</div>` : ""}
      </div>`;
  }

  // Displays the priority summary, filters, and activity cards.
  function render() {

    // Gets all pending activities.
    const all = pendingItems();

    // Separates urgent activities from upcoming activities.
    const urgent = all.filter(x => x.s.urgent);
    const upcoming = all.filter(x => !x.s.urgent);

    // Displays the total number of pending, urgent, and upcoming tasks.
    $("#prioSummary").textContent = `Pending: ${all.length} • Urgent: ${urgent.length} • Upcoming: ${upcoming.length}`;

    // Sets the labels and counts for each filter tab.
    const labels = { urgent: `Urgent (${urgent.length})`, upcoming: `Upcoming (${upcoming.length})`, all: `All pending (${all.length})` };

    // Updates the filter buttons and highlights the selected tab.
    $$("#prioTabs .tab-btn").forEach(b => {
      b.textContent = labels[b.dataset.pfilter];
      b.classList.toggle("active", b.dataset.pfilter === filter);
    });

    // Selects which activities to display based on the active filter.
    const list = filter === "urgent" ? urgent : filter === "upcoming" ? upcoming : all;

    // Gets the container where the priority activities will appear.
    const box = $("#priorityList");

    // Displays a message if there are no activities in the selected filter.
    if (!list.length) {
      box.innerHTML = `<p class="empty">${
        Store.data().activities.length === 0
          ? "No activities yet. Add one from the Activities page."
          : filter === "urgent" ? "Nothing urgent right now. Nice work!" : "No tasks in this view."}</p>`;
      return;
    }

    // Creates and displays a card for each activity.
    box.innerHTML = list.map(card).join("");
  }

  // Sets up the click events for the priority page.
  function init() {

    // Handles clicks on the filter tabs.
    $("#prioTabs").addEventListener("click", e => {
      const b = e.target.closest("[data-pfilter]");
      if (b) setFilter(b.dataset.pfilter);
    });

    // Handles clicks on buttons inside the activity cards.
    $("#priorityList").addEventListener("click", e => {
      const btn = e.target.closest("[data-act]");
      const item = e.target.closest("[data-id]");
      if (!btn || !item) return;

      // Gets the ID of the selected activity.
      const id = item.dataset.id;

      // Shows or hides the activity details.
      if (btn.dataset.act === "details") {
        opened.has(id) ? opened.delete(id) : opened.add(id);
        render();

      // Marks the selected activity as completed.
      } else if (btn.dataset.act === "done") {
        Activities.toggle(id);

      // Deletes the selected activity.
      } else if (btn.dataset.act === "delete") {
        Activities.remove(id);
      }
    });
  }

  // Makes these functions available to other parts of the application.
  return { init, render, setFilter };

})();
