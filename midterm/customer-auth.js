(function () {
  const sessionKey = "pizzahaus-customer-session-v1";

  function saveSession(user) {
    const session = { id: user.id, name: user.name, email: user.email, role: user.role };
    try {
      sessionStorage.setItem(sessionKey, JSON.stringify(session));
    } catch (error) {
      console.error("Unable to save the customer session.", error);
      throw new Error("Sign-in succeeded, but this browser could not save the session.");
    }
    return session;
  }

  function getSession() {
    try {
      const session = JSON.parse(sessionStorage.getItem(sessionKey) || "null");
      return session && session.role === "customer" ? session : null;
    } catch (error) {
      console.error("Unable to read the customer session.", error);
      return null;
    }
  }

  async function createAccount(firstName, middleName, lastName, email, phone, location, password) {
    const result = await window.PizzaHausAPI.request("/api/auth/customer/register", {
      method: "POST",
      body: JSON.stringify({ firstName, middleName, lastName, email, phone, location, password })
    });
    return saveSession(result.user);
  }

  async function signIn(identifier, password) {
    const result = await window.PizzaHausAPI.request("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ identifier, password })
    });
    if (result.user.role !== "customer") throw new Error("Use the staff sign-in page for this account.");
    return saveSession(result.user);
  }

  async function signOut() {
    await window.PizzaHausAPI.request("/api/auth/logout", { method: "POST" });
    sessionStorage.removeItem(sessionKey);
  }

  window.PizzaHausCustomer = { createAccount, signIn, getSession, signOut };

  const accountLink = document.querySelector("#customer-account-link");
  const mobileAccountLink = document.querySelector("#mobile-customer-account");
  const signOutButtons = document.querySelectorAll("[data-customer-signout]");
  if (accountLink && mobileAccountLink && signOutButtons.length) {
    const session = getSession();
    if (session) {
      accountLink.textContent = "My account";
      mobileAccountLink.textContent = "My account";
      signOutButtons.forEach((button) => {
        button.hidden = false;
        button.addEventListener("click", async () => {
          try {
            await signOut();
            window.location.replace("customer-login.html");
          } catch (error) {
            console.error(error);
          }
        });
      });
    }
  }
})();
