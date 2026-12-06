(function () {
  async function add(entry) {
    if (!entry || !Number.isInteger(entry.rating) || entry.rating < 1 || entry.rating > 5 ||
        typeof entry.branch !== "string" || typeof entry.topic !== "string" ||
        typeof entry.isPublic !== "boolean" || typeof entry.email !== "string" ||
        typeof entry.name !== "string" || typeof entry.message !== "string") {
      throw new Error("Complete the feedback form with valid details before submitting.");
    }
    return window.PizzaHausAPI.request("/api/feedback", {
      method: "POST",
      body: JSON.stringify(entry)
    });
  }

  async function render() {
    const dashboard = document.querySelector("[data-feedback-dashboard]");
    if (!dashboard) return;
    const errorMessage = dashboard.querySelector("[data-feedback-error]");
    try {
      const [summary, reviews] = await Promise.all([
        window.PizzaHausAPI.request("/api/feedback/summary"),
        window.PizzaHausAPI.request("/api/feedback/public")
      ]);
      const total = summary.total;
      const average = summary.average;
      const summaryValue = dashboard.querySelector("[data-feedback-average]");
      const summaryStars = dashboard.querySelector("[data-feedback-average-stars]");
      summaryValue.textContent = total ? average.toFixed(1) : "—";
      summaryStars.textContent = "★".repeat(Math.round(average)) + "☆".repeat(5 - Math.round(average));
      summaryStars.setAttribute("aria-label", total ? `Average ${average.toFixed(1)} out of 5 stars` : "No ratings yet");
      dashboard.querySelector("[data-feedback-count]").textContent =
        `${total} ${total === 1 ? "rating" : "ratings"}`;

      for (let rating = 1; rating <= 5; rating += 1) {
        const count = Number(summary.counts[rating] || 0);
        const row = dashboard.querySelector(`[data-rating-row="${rating}"]`);
        row.querySelector("[data-rating-count]").textContent = String(count);
        row.querySelector("[data-rating-bar]").style.width =
          `${total ? Math.round((count / total) * 100) : 0}%`;
      }

      const reviewList = dashboard.querySelector("[data-feedback-list]");
      reviewList.replaceChildren();
      reviews.slice(0, 3).forEach((review) => {
        const item = document.createElement("li");
        item.className = "rounded-xl bg-orange-50 p-4 dark:bg-stone-950";
        const heading = document.createElement("div");
        heading.className = "flex flex-wrap items-center justify-between gap-2";
        const name = document.createElement("strong");
        name.textContent = review.name;
        const stars = document.createElement("span");
        stars.className = "text-amber-500";
        stars.textContent = "★".repeat(review.rating) + "☆".repeat(5 - review.rating);
        stars.setAttribute("aria-label", `${review.rating} out of 5 stars`);
        heading.append(name, stars);
        const message = document.createElement("p");
        message.className = "mt-2 text-sm leading-relaxed text-stone-700 dark:text-stone-200";
        message.textContent = review.message;
        const details = document.createElement("p");
        details.className = "mt-2 text-xs text-stone-500 dark:text-stone-400";
        details.textContent = `${review.branch} · ${new Intl.DateTimeFormat("en", { dateStyle: "medium" }).format(new Date(review.submittedAt))}`;
        item.append(heading, message, details);
        reviewList.append(item);
      });

      const emptyMessage = dashboard.querySelector("[data-feedback-empty]");
      emptyMessage.hidden = reviews.length > 0;
      emptyMessage.textContent = total
        ? "No written comments have been shared publicly yet."
        : "No ratings yet. Be the first to share your experience.";
      errorMessage.hidden = true;
    } catch (error) {
      console.error("Unable to display customer feedback.", error);
      errorMessage.textContent = error.message;
      errorMessage.hidden = false;
    }
  }

  window.PizzaHausFeedback = { add, render };
  render();
})();
