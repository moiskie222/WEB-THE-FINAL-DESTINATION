(function () {
  const sessionKey = "pizzahaus-staff-session-v1";

  function saveSession(user) {
    const session = { id: user.id, role: user.role, name: user.name, email: user.email };
    sessionStorage.setItem(sessionKey, JSON.stringify(session));
    return session;
  }

  async function signIn(email, password) {
    const result = await window.PizzaHausAPI.request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    if (!["admin", "clerk"].includes(result.user.role)) {
      throw new Error("Use the customer sign-in page for this account.");
    }
    return saveSession(result.user);
  }

  async function signOut() {
    await window.PizzaHausAPI.request("/api/auth/logout", { method: "POST" });
    sessionStorage.removeItem(sessionKey);
  }

  async function protectPage() {
    const requiredRole = document.body.dataset.staffRole;
    if (!requiredRole) return;
    let user;
    try {
      ({ user } = await window.PizzaHausAPI.request("/api/auth/session"));
    } catch (error) {
      window.location.replace("staff-login.html");
      return;
    }
    if (!user || (user.role !== requiredRole && user.role !== "admin")) {
      window.location.replace(`staff-login.html?next=${encodeURIComponent(requiredRole)}`);
      return;
    }
    saveSession(user);
    const name = document.querySelector("[data-staff-name]");
    if (name) name.textContent = user.name;
    document.querySelectorAll("[data-admin-only]").forEach((element) => {
      element.hidden = user.role !== "admin";
    });
    document.querySelectorAll("[data-staff-signout]").forEach((button) => {
      button.addEventListener("click", async () => {
        try {
          await signOut();
          window.location.replace("staff-login.html");
        } catch (error) {
          const notice = document.querySelector("#staff-notice, #notice");
          if (notice) {
            notice.textContent = error.message;
            notice.hidden = false;
          } else {
            console.error(error);
          }
        }
      });
    });
    const script = document.createElement("script");
    script.src = document.body.dataset.staffScript;
    script.onerror = () => {
      const notice = document.querySelector("#staff-notice, #notice");
      if (notice) {
        notice.textContent = "The staff page could not be loaded. Reload and try again.";
        notice.hidden = false;
      }
    };
    document.body.append(script);
  }

  window.PizzaHausStaff = { signIn };
  document.addEventListener("DOMContentLoaded", protectPage);
})();
