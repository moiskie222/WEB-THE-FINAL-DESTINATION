const loginForm = document.querySelector("#staff-login-form");
const loginError = document.querySelector("#staff-login-error");
const adminSetupPanel = document.querySelector("#admin-setup-panel");
const adminSetupForm = document.querySelector("#admin-setup-form");
const adminSetupError = document.querySelector("#admin-setup-error");

function openStaffHome(session) {
  window.location.replace(session.role === "admin" ? "admin.html" : "clerk.html");
}

async function checkAdminSetup() {
  try {
    const status = await window.PizzaHausAPI.request("/api/setup/admin-status");
    adminSetupPanel.hidden = !status.available;
  } catch (error) {
    loginError.textContent = `Unable to check administrator setup: ${error.message}`;
    loginError.hidden = false;
  }
}

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.hidden = true;
  const formData = new FormData(loginForm);
  try {
    const session = await window.PizzaHausStaff.signIn(formData.get("username"), formData.get("password"));
    openStaffHome(session);
  } catch (error) {
    loginError.textContent = error.message;
    loginError.hidden = false;
  }
});

adminSetupForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  adminSetupError.hidden = true;
  const formData = new FormData(adminSetupForm);
  const email = formData.get("email");
  const password = formData.get("password");
  if (password !== formData.get("confirmPassword")) {
    adminSetupError.textContent = "The passwords do not match.";
    adminSetupError.hidden = false;
    return;
  }
  try {
    await window.PizzaHausAPI.request("/api/setup/administrator", {
      method: "POST",
      body: JSON.stringify({ email, password })
    });
    window.location.replace("admin.html");
  } catch (error) {
    adminSetupError.textContent = error.message;
    adminSetupError.hidden = false;
  }
});

checkAdminSetup();
