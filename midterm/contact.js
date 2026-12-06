const contactForm = document.querySelector("#contact-form");

if (contactForm) {
  const ratingInputs = [...contactForm.querySelectorAll("input[name='rating']")];
  const ratingStars = [...contactForm.querySelectorAll("input[name='rating'] + span img")];
  const ratingLabel = contactForm.querySelector("#rating-label");
  const topicInputs = [...contactForm.querySelectorAll("input[name='topic']")];
  const orderNumberField = contactForm.querySelector("#order-number-field");
  const orderNumberInput = contactForm.querySelector("#order-number");
  const topicOptions = contactForm.querySelector("[data-topic-options]");
  const branchField = contactForm.querySelector("#branch");
  const formStatus = document.querySelector("#form-status");
  const ratingLabels = ["Poor", "Okay", "Good", "Great", "Excellent"];
  let previewRating = 0;

  branchField.disabled = true;
  window.PizzaHausAPI.request("/api/stores").then((stores) => {
    if (!Array.isArray(stores) || !stores.length) throw new Error("No branch information is available.");
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = "Select a branch";
    const general = document.createElement("option");
    general.value = "Not sure / general question";
    general.textContent = "Not sure / general question";
    branchField.replaceChildren(
      placeholder,
      ...stores.map((store) => {
        const option = document.createElement("option");
        option.value = store.StoreName;
        option.textContent = store.StoreName;
        return option;
      }),
      general
    );
    branchField.disabled = false;
  }).catch((error) => {
    formStatus.textContent = error.message;
    formStatus.className = "rounded-xl bg-red-100 p-4 text-red-800 dark:bg-red-950 dark:text-red-200";
  });

  const updateRatingStars = () => {
    const selectedRating = Number(ratingInputs.find((input) => input.checked)?.value || 0);
    const activeRating = previewRating || selectedRating;
    ratingStars.forEach((star, index) => {
      const active = index < activeRating;
      star.classList.toggle("opacity-30", !active);
      star.classList.toggle("grayscale", !active);
      star.classList.toggle("opacity-100", active);
      star.classList.toggle("grayscale-0", active);
      star.classList.toggle("scale-110", active);
    });
    ratingLabel.textContent = activeRating
      ? ratingLabels[activeRating - 1]
      : "Select a rating";
  };

  const updateOrderNumberVisibility = () => {
    const isOrderIssue = topicInputs.find((input) => input.checked)?.value === "Order issue";
    orderNumberField.classList.toggle("hidden", !isOrderIssue);
    if (!isOrderIssue) orderNumberInput.value = "";
  };

  ratingInputs.forEach((input) => {
    input.addEventListener("change", updateRatingStars);
    input.addEventListener("focus", () => {
      previewRating = Number(input.value);
      updateRatingStars();
    });
    input.addEventListener("blur", () => {
      previewRating = 0;
      updateRatingStars();
    });
    input.parentElement.addEventListener("mouseenter", () => {
      previewRating = Number(input.value);
      updateRatingStars();
    });
    input.parentElement.addEventListener("mouseleave", () => {
      previewRating = 0;
      updateRatingStars();
    });
  });
  topicInputs.forEach((input) => input.addEventListener("change", updateOrderNumberVisibility));
  contactForm.addEventListener("reset", () => requestAnimationFrame(() => {
    previewRating = 0;
    updateRatingStars();
    updateOrderNumberVisibility();
  }));
  updateRatingStars();
  updateOrderNumberVisibility();

  contactForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    const status = formStatus;
    contactForm.querySelectorAll("[aria-invalid='true']").forEach((field) => {
      field.removeAttribute("aria-invalid");
      field.classList.remove("border-red-600");
    });
    topicOptions.classList.remove("rounded-2xl", "p-1", "ring-2", "ring-red-600");
    const invalid = [...contactForm.querySelectorAll("[required]")].filter((field) => !field.validity.valid);

    if (invalid.length) {
      invalid.forEach((field) => {
        field.setAttribute("aria-invalid", "true");
        field.classList.add("border-red-600");
      });
      if (invalid.some((field) => field.name === "topic")) {
        topicOptions.classList.add("rounded-2xl", "p-1", "ring-2", "ring-red-600");
      }
      status.textContent = invalid.some((field) => field.validity.typeMismatch)
        ? "Please enter a valid email address and complete all required fields."
        : "Please complete all required fields.";
      status.className = "rounded-xl bg-red-100 p-4 text-red-800 dark:bg-red-950 dark:text-red-200";
      invalid[0].focus();
      return;
    }

    try {
      if (!window.PizzaHausFeedback || typeof window.PizzaHausFeedback.add !== "function") {
        throw new Error("The feedback service could not be loaded. Reload the page and try again.");
      }
      const selectedRating = Number(ratingInputs.find((input) => input.checked).value);
      await window.PizzaHausFeedback.add({
        name: contactForm.querySelector("#name").value.trim(),
        email: contactForm.querySelector("#email").value.trim(),
        rating: selectedRating,
        branch: contactForm.querySelector("#branch").value,
        topic: topicInputs.find((input) => input.checked).value,
        message: contactForm.querySelector("#message").value.trim(),
        isPublic: contactForm.querySelector("#feedback-public").checked
      });
    } catch (error) {
      status.textContent = error.message;
      status.className = "rounded-xl bg-red-100 p-4 text-red-800 dark:bg-red-950 dark:text-red-200";
      return;
    }

    status.textContent = contactForm.querySelector("#feedback-public").checked
      ? "Thanks! Your rating and opted-in comment are saved to PizzaHaus."
      : "Thanks! Your rating and comment are saved to PizzaHaus. Your comment stays private.";
    status.className = "rounded-xl bg-green-100 p-4 text-green-800 dark:bg-green-950 dark:text-green-200";
    contactForm.reset();
  });
}