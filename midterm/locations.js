const branchSelect = document.querySelector("#location-branch");

if (branchSelect) {
  const status = document.querySelector("#store-status");
  const statusLabel = status.querySelector("[data-status-label]");
  const statusDot = status.querySelector("[data-status-dot]");
  const locationField = document.querySelector("#store-location");
  const hoursField = document.querySelector("#store-hours");
  const map = document.querySelector("#store-map");
  const directions = document.querySelector("#store-directions");
  let selectedStore = null;

  function parseHours(value) {
    const match = String(value).match(
      /(\d{1,2}):(\d{2})\s*(AM|PM)\s*-\s*(\d{1,2}):(\d{2})\s*(AM|PM)/i
    );
    if (!match) return null;
    const minutes = (hour, minute, meridiem) => {
      let normalizedHour = Number(hour) % 12;
      if (meridiem.toUpperCase() === "PM") normalizedHour += 12;
      return normalizedHour * 60 + Number(minute);
    };
    return {
      opens: minutes(match[1], match[2], match[3]),
      closes: minutes(match[4], match[5], match[6])
    };
  }

  function updateStatus() {
    if (!selectedStore) return;
    const hours = parseHours(selectedStore.OperatingHours);
    if (!hours) {
      statusLabel.textContent = "Hours unavailable";
      status.classList.remove("bg-emerald-100", "text-emerald-800", "dark:bg-emerald-900/40", "dark:text-emerald-300", "bg-red-100", "text-red-800", "dark:bg-red-900/40", "dark:text-red-300");
      statusDot.className = "h-2 w-2 rounded-full bg-stone-400";
      return;
    }
    const parts = new Intl.DateTimeFormat("en-US", {
      timeZone: "Asia/Manila",
      hour: "numeric",
      minute: "numeric",
      hour12: false
    }).formatToParts(new Date());
    const currentTime = Number(parts.find((part) => part.type === "hour").value) * 60 +
      Number(parts.find((part) => part.type === "minute").value);
    const isOpen = currentTime >= hours.opens && currentTime < hours.closes;
    statusLabel.textContent = isOpen ? `Open now · ${selectedStore.OperatingHours}` : `Closed · ${selectedStore.OperatingHours}`;
    statusDot.className = `h-2 w-2 rounded-full ${isOpen ? "bg-emerald-500" : "bg-red-500"}`;
    status.classList.toggle("bg-emerald-100", isOpen);
    status.classList.toggle("text-emerald-800", isOpen);
    status.classList.toggle("dark:bg-emerald-900/40", isOpen);
    status.classList.toggle("dark:text-emerald-300", isOpen);
    status.classList.toggle("bg-red-100", !isOpen);
    status.classList.toggle("text-red-800", !isOpen);
    status.classList.toggle("dark:bg-red-900/40", !isOpen);
    status.classList.toggle("dark:text-red-300", !isOpen);
  }

  function selectStore(stores) {
    selectedStore = stores.find((store) => String(store.StoreID) === branchSelect.value);
    if (!selectedStore) return;
    locationField.textContent = selectedStore.Location;
    hoursField.textContent = selectedStore.OperatingHours;
    map.title = `${selectedStore.StoreName} map`;
    map.src = `https://maps.google.com/maps?q=${encodeURIComponent(selectedStore.Location)}&z=14&output=embed`;
    directions.href = `https://maps.google.com/maps?q=${encodeURIComponent(selectedStore.Location)}`;
    updateStatus();
  }

  window.PizzaHausAPI.request("/api/stores").then((stores) => {
    if (!Array.isArray(stores) || !stores.length) throw new Error("No branch information is available.");
    branchSelect.replaceChildren(...stores.map((store) => {
      const option = document.createElement("option");
      option.value = String(store.StoreID);
      option.textContent = store.StoreName;
      return option;
    }));
    branchSelect.disabled = false;
    branchSelect.addEventListener("change", () => selectStore(stores));
    selectStore(stores);
    window.setInterval(updateStatus, 60_000);
  }).catch((error) => {
    locationField.textContent = error.message;
    statusLabel.textContent = "Branch information unavailable";
    statusDot.className = "h-2 w-2 rounded-full bg-red-500";
  });
}
