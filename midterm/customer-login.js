const loginForm = document.querySelector("#customer-login-form");
const createForm = document.querySelector("#customer-create-form");
const title = document.querySelector("#customer-auth-title");
const authCard = document.querySelector(".customer-auth-card");
const subtitle = document.querySelector("[data-auth-subtitle]");
const tabs = document.querySelectorAll("[data-auth-mode]");
const welcomeModes = document.querySelectorAll("[data-welcome-mode]");

function returnAfterSignIn() {
  const next = new URLSearchParams(window.location.search).get("next");
  const allowedPages = new Set(["index.html", "page1.html", "page2.html", "page3.html"]);
  const page = next ? next.split(/[?#]/)[0] : "index.html";
  window.location.replace(allowedPages.has(page) ? page : "index.html");
}

function showAuthMode(mode) {
  const creating = mode === "create";
  const subtitles = {
    login: "Sign in to your customer account to continue.",
    create: "Create an account to order from PizzaHaus."
  };
  [loginForm, createForm].forEach((form) => {
    form.querySelector(".customer-auth-message").hidden = true;
  });
  loginForm.hidden = creating;
  createForm.hidden = !creating;
  authCard.classList.toggle("is-create", creating);
  welcomeModes.forEach((welcome) => {
    welcome.hidden = welcome.dataset.welcomeMode !== mode;
  });
  title.textContent = creating ? "Create your account" : "Sign in";
  subtitle.textContent = subtitles[mode];
  tabs.forEach((tab) => {
    const active = tab.dataset.authMode === mode;
    tab.classList.toggle("is-active", active);
    tab.setAttribute("aria-pressed", String(active));
  });
}

function showMessage(form, message) {
  const notice = form.querySelector(".customer-auth-message");
  notice.textContent = message;
  notice.hidden = false;
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => showAuthMode(tab.dataset.authMode));
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const notice = loginForm.querySelector(".customer-auth-message");
  notice.hidden = true;
  if (!loginForm.reportValidity()) return;

  const formData = new FormData(loginForm);
  try {
    const session = await window.PizzaHausCustomer.signIn(formData.get("identifier"), formData.get("password"));
    if (!session) {
      showMessage(loginForm, "That email/phone or password did not match a customer account.");
      return;
    }
    returnAfterSignIn();
  } catch (error) {
    showMessage(loginForm, error.message);
  }
});

createForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const notice = createForm.querySelector(".customer-auth-message");
  notice.hidden = true;
  if (!createForm.reportValidity()) return;

  const formData = new FormData(createForm);
  if (formData.get("password") !== formData.get("confirmPassword")) {
    showMessage(createForm, "The passwords do not match.");
    return;
  }
  try {
    await window.PizzaHausCustomer.createAccount(
      formData.get("firstName"),
      formData.get("middleName"),
      formData.get("lastName"),
      formData.get("email"),
      formData.get("phone"),
      formData.get("location"),
      formData.get("password")
    );
    returnAfterSignIn();
  } catch (error) {
    showMessage(createForm, error.message);
  }
});

