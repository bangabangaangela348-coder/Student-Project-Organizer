"use strict";
/* =========================================================
   settings.js — WBS I1–I5: profile view/edit, account settings,
   switch account, logout
   ========================================================= */

const Settings = (() => {
  function render() {
    const u = Store.currentUser();
    if (!u) return;

    $("#profileRows").innerHTML = [
      ["Full name", u.fullName], ["Username", u.username], ["Email", u.email]
    ].map(([k, v], i, arr) =>
      `<div class="settings-row ${i === arr.length - 1 ? "no-border" : ""}"><span>${k}</span><span>${esc(v)}</span></div>`).join("");

    $("#darkToggle").checked = Store.theme() !== "light";

    $("#accountList").innerHTML = Store.users().map((acc, i, arr) => `
      <div class="settings-row ${i === arr.length - 1 ? "no-border" : ""}" data-id="${acc.id}">
        <span style="color:var(--text)">${esc(acc.fullName)} <span class="sub">@${esc(acc.username)}</span></span>
        ${acc.id === u.id
          ? '<span class="tag-active">Active</span>'
          : '<button class="btn-sm" data-act="switch">Switch</button>'}
      </div>`).join("");
  }

  function editProfile() {
    const u = Store.currentUser();
    Modal.open({
      title: "Edit profile",
      submitText: "Update",
      fields: [
        { name: "fullName", label: "Full name", value: u.fullName },
        { name: "email", label: "Email", type: "email", value: u.email },
        { name: "username", label: "Username", value: u.username },
        { name: "password", label: "New password (leave blank to keep current)", type: "password", value: "" }
      ],
      onSubmit: v => {
        const fields = ["fullName", "email", "username"];
        if (v.password) fields.push("password");
        const errors = { ...Auth.uniqueErrors(v, u.id), ...Auth.validate(v, fields) };
        if (Object.keys(errors).length) return errors;
        const patch = { fullName: v.fullName, email: v.email.toLowerCase(), username: v.username };
        if (v.password) patch.password = v.password;
        Store.updateUser(u.id, patch);
        Store.save();
        toast("Profile updated");
      }
    });
  }

  function switchAccount(id) {
    const acc = Store.users().find(u => u.id === id);
    if (!acc) return;
    Modal.open({
      title: `Switch to ${acc.fullName}`,
      message: `Enter the password for @${acc.username}.`,
      submitText: "Switch",
      fields: [{ name: "password", label: "Password", type: "password", value: "" }],
      onSubmit: v => {
        const res = Auth.switchTo(id, v.password);
        if (!res.ok) return { password: res.error };
        toast(`Switched to ${acc.fullName}`);
        App.start();
      }
    });
  }

  function init() {
    $("#editProfileBtn").addEventListener("click", editProfile);
    $("#addAccountBtn").addEventListener("click", () => Auth.showAuth("register"));
    $("#logoutBtn").addEventListener("click", () => Auth.logout());
    $("#darkToggle").addEventListener("change", e => {
      Store.setTheme(e.target.checked ? "dark" : "light");
      App.applyTheme();
    });
    $("#accountList").addEventListener("click", e => {
      const btn = e.target.closest('[data-act="switch"]');
      if (btn) switchAccount(btn.closest("[data-id]").dataset.id);
    });
  }

  return { init, render };
})();

/* ADD-ON: DELETE ACCOUNT WITH APP CONFIRMATION */
(() => {
  const accountList = document.querySelector("#accountList");
  if (!accountList) return;

  function addDeleteButtons() {
    accountList.querySelectorAll(".settings-row[data-id]").forEach(row => {
      if (row.querySelector('[data-act="delete"]')) return;

      const activeLabel = row.querySelector(".tag-active");
      const switchButton = row.querySelector('[data-act="switch"]');

      const actions = document.createElement("span");
      actions.style.display = "flex";
      actions.style.alignItems = "center";
      actions.style.gap = "8px";

      if (activeLabel) actions.appendChild(activeLabel);
      if (switchButton) actions.appendChild(switchButton);

      const deleteButton = document.createElement("button");
      deleteButton.type = "button";
      deleteButton.className = "btn-sm btn-delete";
      deleteButton.textContent = "Delete";
      deleteButton.dataset.act = "delete";

      // Prevent deleting the active account
      deleteButton.disabled =
        row.dataset.id === String(Store.session());

      actions.appendChild(deleteButton);
      row.appendChild(actions);
    });
  }

  const observer = new MutationObserver(addDeleteButtons);
  observer.observe(accountList, { childList: true });

  addDeleteButtons();

  accountList.addEventListener("click", e => {
    const button = e.target.closest('[data-act="delete"]');
    if (!button || button.disabled) return;

    const row = button.closest(".settings-row[data-id]");
    if (!row) return;

    const id = row.dataset.id;
    const account = Store.users().find(
      user => String(user.id) === id
    );

    if (!account) return;

    // Use the same confirmation dialog as Delete Subject
    Modal.confirm(
      `Delete account "${account.fullName}"?`,
      {
        title: "Delete account",
        confirmText: "Delete",
        danger: true
      },
      () => {
        const updatedUsers = Store.users().filter(
          user => String(user.id) !== id
        );

        Store.saveUsers(updatedUsers);

        // Remove the account's saved data
        localStorage.removeItem("spm_data_" + id);

        Settings.render();
        toast("Account deleted");
      }
    );
  });
})();

