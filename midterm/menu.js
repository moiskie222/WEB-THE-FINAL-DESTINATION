const menuSearch = document.querySelector("#menu-search");
const categoryButtons = [...document.querySelectorAll(".category-filter")];

if (menuSearch && categoryButtons.length) {
  const data = window.PizzaHausData;
  const buyModal = document.querySelector("#buy-modal");
  const orderModal = document.querySelector("#order-modal");
  const deliveryDetails = document.querySelector("#delivery-details");
  const fulfillmentOptions = [...document.querySelectorAll('input[name="fulfillment"]')];
  const locationField = document.querySelector("#delivery-location");
  const barangayField = document.querySelector("#delivery-barangay");
  const phoneField = document.querySelector("#customer-phone");
  const storeField = document.querySelector("#order-store");
  const paymentField = document.querySelector("#payment-method");
  const customerNameField = document.querySelector("#customer-name");
  const deliveryNotesField = document.querySelector("#delivery-notes");
  const favoritesPanel = document.querySelector("#favorites-panel");
  const orders = new Map();
  const customizationPrices = { size: new Map(), crust: new Map(), topping: new Map() };
  let favorites = [];
  let selectedItem = null;
  let buyQuantity = 1;
  let selectedCategory = "all";
  let catalogReady = false;
  let restoringDraft = false;
  let draftSaveTimer = null;
  let draftRevision = 0;
  let draftWriteQueue = Promise.resolve();
  let savingFavorites = false;

  function getCustomerSession() {
    try {
      const session = JSON.parse(sessionStorage.getItem("pizzahaus-customer-session-v1") || "null");
      return session && session.role === "customer" ? session : null;
    } catch (error) {
      console.error("Unable to read the customer session.", error);
      return null;
    }
  }

  function requireCustomerLogin(status) {
    if (getCustomerSession()) return true;
    status.textContent = "Sign in to your customer account before placing an order.";
    status.classList.remove("hidden");
    window.location.replace("customer-login.html?next=page1.html");
    return false;
  }

  const pesos = (value) => `P${Number(value).toFixed(2)}`;
  const escapeHtml = (value) => String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  })[char]);
  const setModalVisibility = (modal, visible) => {
    if (!modal) return;
    modal.classList.toggle("hidden", !visible);
    modal.classList.toggle("flex", visible);
    modal.style.display = visible ? "flex" : "none";
  };
  const optionExtra = (select) => Number(select.selectedOptions[0].dataset.extra || 0);
  const toppingExtra = (name) => customizationPrices.topping.get(name) || 0;
  function showStatus(message, isError) {
    const status = document.querySelector("#menu-status");
    status.textContent = message;
    status.classList.toggle("text-red-700", Boolean(isError));
    status.classList.toggle("text-emerald-700", !isError);
  }

  function persistDraft(clearWhenEmpty) {
    if (restoringDraft || !getCustomerSession()) return;
    const items = [...orders.values()];
    const revision = ++draftRevision;
    window.clearTimeout(draftSaveTimer);
    if (!items.length) {
      if (clearWhenEmpty) {
        draftWriteQueue = draftWriteQueue.catch(() => {}).then(() => {
          if (revision === draftRevision) return data.clearDraft();
        }).catch((error) => showStatus(error.message, true));
      }
      return;
    }
    if (!storeField.value) return;
    const draft = {
        items: items.map((item) => ({
          name: item.name,
          size: item.size,
          crust: item.crust,
          toppings: item.toppings,
          quantity: item.quantity
        })),
        customerName: customerNameField.value,
        phone: phoneField.value,
        fulfillment: document.querySelector('input[name="fulfillment"]:checked').value,
        location: locationField.value,
        barangay: barangayField.value,
        notes: deliveryNotesField.value,
        storeId: Number(storeField.value)
      };
    draftSaveTimer = window.setTimeout(async () => {
      if (revision !== draftRevision) return;
      draftWriteQueue = draftWriteQueue.catch(() => {}).then(() => {
        if (revision === draftRevision) return data.saveDraft(draft);
      }).catch((error) => showStatus(error.message, true));
    }, 350);
  }

  function renderFavorites() {
    document.querySelector("#favorite-count").textContent = String(favorites.length);
    const favoriteItems = menuItems.filter(({ item: _item, menuItem }) => favorites.includes(menuItem.MenuItemID));
    favoritesPanel.innerHTML = favoriteItems.length
      ? `<div class="flex flex-wrap items-center justify-between gap-3"><strong>Your saved pizzas</strong><button id="clear-favorites" class="text-sm font-bold text-red-800" type="button">Clear all</button></div><div class="mt-3 flex flex-wrap gap-2">${favoriteItems.map(({ item }) => `<button class="favorite-shortcut rounded-full bg-orange-100 px-3 py-2 text-sm font-bold dark:bg-stone-800" type="button" data-item="${escapeHtml(item.dataset.itemName)}">${escapeHtml(item.dataset.itemName)}</button>`).join("")}</div>`
      : '<p class="text-sm text-stone-600 dark:text-stone-300">Sign in and tap a heart to save a favorite to your account.</p>';
    favoritesPanel.querySelector("#clear-favorites")?.addEventListener("click", async () => {
      try {
        favorites = await data.saveFavorites([]);
        renderFavorites();
        menuItems.forEach(({ item, menuItem }) => updateFavoriteButton(item, menuItem));
      } catch (error) {
        showStatus(error.message, true);
      }
    });
    favoritesPanel.querySelectorAll(".favorite-shortcut").forEach((button) => {
      button.addEventListener("click", () => {
        menuSearch.value = button.dataset.item;
        selectedCategory = "all";
        categoryButtons[0].click();
        menuSearch.dispatchEvent(new Event("input"));
        document.querySelector("#menu-search").scrollIntoView({ behavior: "smooth", block: "center" });
      });
    });
  }

  function updateFavoriteButton(item, menuItem) {
    const button = item.querySelector(".favorite-toggle");
    if (!button) return;
    const favorite = favorites.includes(menuItem.MenuItemID);
    button.disabled = !catalogReady || savingFavorites;
    button.textContent = favorite ? "♥" : "♡";
    button.setAttribute("aria-pressed", String(favorite));
    button.setAttribute("aria-label", `${favorite ? "Remove" : "Save"} ${item.dataset.itemName} ${favorite ? "from" : "to"} favorites`);
  }

  function updateOrder(clearWhenEmpty) {
    const entries = [...orders.values()];
    const itemCount = entries.reduce((total, order) => total + order.quantity, 0);
    const total = entries.reduce((sum, order) => sum + order.unitPrice * order.quantity, 0);
    document.querySelector("#order-count").textContent = String(itemCount);
    document.querySelector("#order-total").textContent = pesos(total);
    document.querySelector("#cart-total").textContent = pesos(total);
    const list = document.querySelector("#order-list");
    const placeOrderButton = document.querySelector("#place-order");
    placeOrderButton.disabled = !entries.length;
    placeOrderButton.textContent = getCustomerSession() ? "Place order" : "Sign in to place order";
    if (entries.length) {
      list.classList.remove("hidden");
      document.querySelector("#order-total").parentElement.classList.remove("hidden");
      document.querySelector("#place-order").classList.remove("hidden");
      document.querySelector("#order-confirmation").classList.add("hidden");
      document.querySelector("#order-modal-title").textContent = "Your cart & order history";
      const isDelivery = document.querySelector('input[name="fulfillment"]:checked').value === "delivery";
      deliveryDetails.classList.toggle("hidden", !isDelivery);
      locationField.required = isDelivery;
      barangayField.required = isDelivery;
    }
    list.innerHTML = entries.length ? entries.map((order, index) => `
      <div class="flex items-center justify-between gap-3 rounded-xl bg-orange-50 p-4 dark:bg-stone-950">
        <div><strong>${escapeHtml(order.name)}</strong>
          <p class="text-sm text-stone-600 dark:text-stone-300">${order.size}" · ${escapeHtml(order.crust)}${order.toppings.length ? ` · ${escapeHtml(order.toppings.join(", "))}` : ""}</p>
          <p class="text-sm text-stone-600 dark:text-stone-300">${order.quantity} × ${pesos(order.unitPrice)}</p>
        </div>
        <button class="remove-order rounded-lg border border-red-800 px-3 py-2 text-sm font-bold text-red-800" type="button" data-order-index="${index}" aria-label="Remove ${escapeHtml(order.name)}">Remove</button>
      </div>`).join("")
      : '<p class="rounded-xl bg-orange-50 p-4 text-center text-stone-600 dark:bg-stone-950 dark:text-stone-300">No items yet. Add a pizza to get started.</p>';
    persistDraft(clearWhenEmpty);
  }

  function renderOrderHistory() {
    const historyPanel = document.querySelector("#order-history");
    try {
      const history = data.getOrders().slice().reverse();
      historyPanel.innerHTML = history.length ? history.map((order) => `
        <article class="rounded-xl border border-orange-100 p-3 dark:border-stone-700">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <strong>${escapeHtml(order.Reference || "Order")}</strong>
            <span class="rounded-full bg-orange-100 px-3 py-1 text-xs font-bold dark:bg-stone-800">${escapeHtml(order.Status || "Received")}</span>
          </div>
          <p class="mt-2 text-sm">${escapeHtml((order.OrderItems || []).map((item) =>
            `${item.Quantity} × ${item.ItemName} (${item.Size}" ${item.Crust}${item.Toppings.length ? `, ${item.Toppings.join(", ")}` : ""})`
          ).join(", "))}</p>
          <p class="mt-1 text-xs text-stone-500 dark:text-stone-400">${escapeHtml(order.OrderDateTime || "")} · ${escapeHtml(order.PaymentMethod || "Payment not selected")} · ${pesos(order.Total || 0)}</p>
          <p class="mt-1 text-xs text-stone-500 dark:text-stone-400">${escapeHtml(order.PaymentStatus || "—")}</p>
        </article>`).join("")
        : '<p class="rounded-xl bg-orange-50 p-3 text-sm text-stone-600 dark:bg-stone-950 dark:text-stone-300">No submitted orders found for this account yet.</p>';
    } catch (error) {
      historyPanel.textContent = error.message;
      showStatus(error.message, true);
    }
  }

  function currentCustomizedPrice() {
    return selectedItem.price + optionExtra(document.querySelector("#custom-size")) +
      optionExtra(document.querySelector("#custom-crust")) +
      [...document.querySelectorAll('input[name="extra-topping"]:checked')]
        .reduce((total, input) => total + toppingExtra(input.value), 0);
  }

  function updateBuyQuantity() {
    const unitPrice = currentCustomizedPrice();
    document.querySelector("#buy-quantity").textContent = String(buyQuantity);
    document.querySelector("#buy-modal-price").textContent = `${pesos(unitPrice)} each`;
    document.querySelector("#buy-total").textContent = pesos(unitPrice * buyQuantity);
  }

  function addOrder(item, quantity, options) {
    const key = [item.name, options.size, options.crust, ...options.toppings].join("|");
    const existing = orders.get(key);
    orders.set(key, {
      ...item,
      ...options,
      unitPrice: item.price + options.sizeExtra + options.crustExtra +
        options.toppings.reduce((total, topping) => total + toppingExtra(topping), 0),
      quantity: (existing?.quantity || 0) + quantity
    });
    updateOrder();
  }

  function restoreDraft() {
    return data.getDraft().then((draft) => {
      if (!draft) return;
      if (draft.items.some((item) => !item || typeof item.name !== "string" ||
          !Array.isArray(item.toppings) || !Number.isFinite(Number(item.size)) ||
          !Number.isFinite(Number(item.quantity)) || Number(item.quantity) < 1)) {
        throw new Error("Your saved order draft contains invalid items and could not be restored.");
      }
      restoringDraft = true;
      let branchUnavailable = false;
      const restoredEntries = [];
      draft.items.forEach((savedItem) => {
        const normalizedName = normalizeItemName(savedItem.name);
        const target = menuNameAliases[normalizedName] || normalizedName;
        const entry = menuItems.find(({ menuItem }) => {
          const itemName = normalizeItemName(menuItem.name);
          const databaseName = normalizeItemName(menuItem.DatabaseName || "");
          return itemName === normalizedName || Boolean(databaseName) &&
            (databaseName === target || databaseName.includes(target) || target.includes(databaseName));
        });
        if (!entry || !entry.menuItem.MenuItemID) {
          throw new Error(`The saved menu item "${savedItem.name}" is no longer available.`);
        }
        const sizeOption = [...document.querySelector("#custom-size").options]
          .find((option) => Number(option.value) === Number(savedItem.size));
        const crustOption = [...document.querySelector("#custom-crust").options]
          .find((option) => option.value === savedItem.crust);
        if (!sizeOption || !crustOption) throw new Error("A saved cart item has invalid customization.");
        const toppings = savedItem.toppings.map(String);
        if (toppings.some((topping) => !customizationPrices.topping.has(topping))) {
          throw new Error("A saved cart contains a topping that is no longer available.");
        }
        const options = {
          size: Number(sizeOption.value),
          sizeExtra: Number(sizeOption.dataset.extra || 0),
          crust: crustOption.value,
          crustExtra: Number(crustOption.dataset.extra || 0),
          toppings
        };
        const key = [entry.menuItem.name, options.size, options.crust, ...toppings].join("|");
        restoredEntries.push([key, {
          ...entry.menuItem,
          ...options,
          unitPrice: entry.menuItem.price + options.sizeExtra + options.crustExtra +
            toppings.reduce((total, topping) => total + toppingExtra(topping), 0),
          quantity: Number(savedItem.quantity)
        }]);
      });
      customerNameField.value = draft.customerName || "";
      phoneField.value = draft.phone || "";
      locationField.value = draft.location || "";
      barangayField.value = draft.barangay || "";
      deliveryNotesField.value = draft.notes || "";
      if ([...storeField.options].some((option) => Number(option.value) === Number(draft.storeId))) {
        storeField.value = String(draft.storeId);
      } else {
        branchUnavailable = true;
        storeField.selectedIndex = 0;
      }
      const fulfillment = fulfillmentOptions.find((option) => option.value === draft.fulfillment);
      if (fulfillment) fulfillment.checked = true;
      restoredEntries.forEach(([key, item]) => orders.set(key, item));
      fulfillmentOptions[0]?.dispatchEvent(new Event("change"));
      updateOrder();
      updateBranchDetails();
      showStatus(
        branchUnavailable
          ? "Your saved cart was restored, but its branch is no longer available. Review the selected branch."
          : "Your saved cart and checkout details were restored.",
        branchUnavailable
      );
    }).catch((error) => {
      showStatus(error.message, true);
    }).finally(() => {
      restoringDraft = false;
      if (orders.size) persistDraft();
    });
  }

  function openBuyModal(item) {
    selectedItem = item;
    buyQuantity = 1;
    document.querySelector("#buy-modal-title").textContent = item.name;
    document.querySelector("#custom-size").value = "10";
    document.querySelector("#custom-crust").value = "Classic";
    document.querySelectorAll('input[name="extra-topping"]').forEach((input) => { input.checked = false; });
    updateBuyQuantity();
    setModalVisibility(buyModal, true);
  }

  const menuSections = [...document.querySelectorAll("[data-menu-category]")];
  const menuItems = menuSections.flatMap((section) =>
    [...section.querySelectorAll("article")].map((item) => {
      const name = item.querySelector("h2")?.textContent.trim() || "";
      const priceElement = item.querySelector("h2")?.parentElement.querySelector("span");
      if (!name || !priceElement) throw new Error("A menu item is missing its name or price.");
      priceElement.textContent = "Loading price…";
      item.dataset.itemName = name;
      const menuItem = { name, price: 0, MenuItemID: null, available: false };
      const badge = document.createElement("span");
      const lowerName = name.toLocaleLowerCase();
      if (section.dataset.menuCategory === "Special Pizza Combo") {
        badge.className = "menu-badge promo";
        badge.textContent = "Shareable combo";
      } else if (/pepperoni|spicy/.test(lowerName)) {
        badge.className = "menu-badge spicy";
        badge.textContent = "Spicy";
      } else if (/tuna|corn|garden|mushroom|crab/.test(lowerName)) {
        badge.className = "menu-badge veggie";
        badge.textContent = /garden|mushroom|corn|tuna|crab/.test(lowerName) ? "Fresh" : "Vegetarian";
      } else {
        badge.className = "menu-badge";
        badge.textContent = "Best seller";
      }
      item.prepend(badge);
      const favoriteButton = document.createElement("button");
      favoriteButton.className = "favorite-toggle absolute right-3 top-3 z-10 grid h-11 w-11 place-items-center rounded-full bg-white/90 text-2xl leading-none text-red-700 shadow-md backdrop-blur transition hover:scale-110 hover:bg-white dark:bg-stone-900/90 dark:text-orange-300 dark:hover:bg-stone-800";
      favoriteButton.type = "button";
      favoriteButton.disabled = true;
      favoriteButton.addEventListener("click", async () => {
        if (!requireCustomerLogin(document.querySelector("#menu-status"))) return;
        if (!menuItem.MenuItemID || savingFavorites) return;
        savingFavorites = true;
        menuItems.forEach(({ item: menuCard, menuItem: cardItem }) => updateFavoriteButton(menuCard, cardItem));
        const nextFavorites = favorites.includes(menuItem.MenuItemID)
          ? favorites.filter((favorite) => favorite !== menuItem.MenuItemID)
          : [...favorites, menuItem.MenuItemID];
        try {
          favorites = await data.saveFavorites(nextFavorites);
          renderFavorites();
        } catch (error) {
          showStatus(error.message, true);
        } finally {
          savingFavorites = false;
          menuItems.forEach(({ item: menuCard, menuItem: cardItem }) => updateFavoriteButton(menuCard, cardItem));
        }
      });
      item.append(favoriteButton);
      const actions = document.createElement("div");
      actions.className = "mt-4 grid grid-cols-[1fr_auto] gap-2";
      actions.innerHTML = `
        <button class="add-order rounded-full bg-red-800 px-3 py-3 font-bold text-white hover:bg-red-900" type="button" disabled>Buy</button>
        <button class="menu-buy-now rounded-full border border-red-800 px-3 py-3 font-bold text-red-800 hover:bg-orange-100 dark:border-orange-300 dark:text-orange-300" type="button" disabled>Customize</button>`;
      actions.querySelector(".add-order").setAttribute("aria-label", `Buy ${name}`);
      actions.querySelector(".menu-buy-now").setAttribute("aria-label", `Customize ${name}`);
      actions.querySelector(".add-order").addEventListener("click", () => {
        if (!requireCustomerLogin(document.querySelector("#menu-status"))) return;
        addOrder(menuItem, 1, { size: 10, sizeExtra: 0, crust: "Classic", crustExtra: 0, toppings: [] });
        showStatus(`${name} was added to your order.`);
      });
      actions.querySelector(".menu-buy-now").addEventListener("click", () => {
        if (requireCustomerLogin(document.querySelector("#menu-status"))) openBuyModal(menuItem);
      });
      item.querySelector(".p-5")?.append(actions);
      updateFavoriteButton(item, menuItem);
      return { item, section, menuItem, searchText: item.textContent.toLocaleLowerCase() };
    })
  );

  function normalizeItemName(name) {
    return String(name).toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, " ")
      .trim().replace(/\s+/g, " ");
  }

  const menuNameAliases = {
    "ham cheese": "ham and cheese",
    "pork floss": "porkfloss",
    "pizza haus special": "pizzahaus special",
    "cheese burger": "cheeseburger",
    "combo a": "regular ham and cheese and 1 5 coke",
    "combo b": "regular ham and cheese and hawaiian and 1 5 coke"
  };
  function findDatabaseMenuItem(name, databaseItems) {
    const normalizedName = normalizeItemName(name);
    const target = menuNameAliases[normalizedName] || normalizedName;
    return databaseItems.find((candidate) => {
      const candidateName = normalizeItemName(candidate.ItemName);
      return candidateName === target || candidateName.includes(target) || target.includes(candidateName);
    });
  }

  async function migrateLegacyCustomerData(databaseItems, stores) {
    const draftKey = "pizzahaus-order-draft-v1";
    const favoritesKey = "pizzahaus-favorites-v1";
    const availabilityKey = "pizzahaus-menu-availability-v1";
    const legacyDraftValue = localStorage.getItem(draftKey);
    const legacyFavoritesValue = localStorage.getItem(favoritesKey);
    if (!legacyDraftValue && !legacyFavoritesValue) {
      localStorage.removeItem(availabilityKey);
      return;
    }

    const [savedDraft, savedFavorites] = await Promise.all([data.getDraft(), data.getFavorites()]);
    if (!savedDraft && legacyDraftValue) {
      const legacy = JSON.parse(legacyDraftValue);
      if (!legacy || !Array.isArray(legacy.items) || !legacy.items.length) {
        throw new Error("Your previous cart could not be migrated because its saved data is invalid.");
      }
      const items = legacy.items.map((item) => {
        const menuItem = findDatabaseMenuItem(item.name, databaseItems);
        const size = Number(item.size);
        const crust = String(item.crust || "");
        const toppings = Array.isArray(item.toppings) ? item.toppings.map(String) : [];
        if (!menuItem || !customizationPrices.size.has(String(size)) ||
            !customizationPrices.crust.has(crust) ||
            toppings.some((topping) => !customizationPrices.topping.has(topping)) ||
            !Number.isInteger(Number(item.quantity)) || Number(item.quantity) < 1) {
          throw new Error("Your previous cart contains an item or option that is no longer available.");
        }
        return { name: item.name, size, crust, toppings, quantity: Number(item.quantity) };
      });
      const storeId = Number(legacy.branch);
      const store = stores.find((entry) => entry.StoreID === storeId) || stores[0];
      await data.saveDraft({
        items,
        customerName: legacy.customerName || "",
        phone: legacy.phone || "",
        fulfillment: legacy.fulfillment === "pickup" ? "pickup" : "delivery",
        location: legacy.location || "",
        barangay: legacy.barangay || "",
        notes: legacy.notes || "",
        storeId: store.StoreID
      });
    }

    if (legacyFavoritesValue) {
      const names = JSON.parse(legacyFavoritesValue);
      if (!Array.isArray(names) || names.some((name) => typeof name !== "string")) {
        throw new Error("Your previous favorites could not be migrated because their saved data is invalid.");
      }
      const favoriteIds = names.map((name) => findDatabaseMenuItem(name, databaseItems)?.MenuItemID).filter(Boolean);
      const mergedFavorites = [...new Set([...savedFavorites, ...favoriteIds])];
      if (mergedFavorites.length !== savedFavorites.length) await data.saveFavorites(mergedFavorites);
    }
    localStorage.removeItem(draftKey);
    localStorage.removeItem(favoritesKey);
    localStorage.removeItem(availabilityKey);
  }

  function updateBranchDetails() {
    const selected = storeField.selectedOptions[0];
    document.querySelector("#branch-name").textContent = selected?.dataset.storeName || "No branch selected";
    document.querySelector("#branch-location").textContent = selected?.dataset.storeLocation || "";
  }

  function loadCustomizationOptions(options) {
    const groups = { size: [], crust: [], topping: [] };
    options.forEach((option) => {
      if (groups[option.OptionType]) groups[option.OptionType].push(option);
    });
    if (!groups.size.length || !groups.crust.length) {
      throw new Error("Pizza customization options are not configured.");
    }
    Object.keys(customizationPrices).forEach((type) => {
      customizationPrices[type] = new Map(groups[type].map((option) =>
        [option.OptionName, Number(option.PriceDelta)]
      ));
    });
    const sizeSelect = document.querySelector("#custom-size");
    const crustSelect = document.querySelector("#custom-crust");
    sizeSelect.replaceChildren(...groups.size.map((option) => {
      const element = document.createElement("option");
      element.value = option.OptionName;
      element.dataset.extra = String(option.PriceDelta);
      element.textContent = `${option.OptionName} inch${Number(option.PriceDelta) ? ` · +${pesos(option.PriceDelta)}` : ""}`;
      return element;
    }));
    crustSelect.replaceChildren(...groups.crust.map((option) => {
      const element = document.createElement("option");
      element.value = option.OptionName;
      element.dataset.extra = String(option.PriceDelta);
      element.textContent = `${option.OptionName}${Number(option.PriceDelta) ? ` · +${pesos(option.PriceDelta)}` : ""}`;
      return element;
    }));
    const toppingContainer = document.querySelector("#extra-toppings");
    toppingContainer.replaceChildren(...groups.topping.map((option) => {
      const label = document.createElement("label");
      label.className = "flex items-center gap-2";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.name = "extra-topping";
      input.value = option.OptionName;
      input.addEventListener("change", updateBuyQuantity);
      label.append(input, document.createTextNode(
        ` ${option.OptionName}${Number(option.PriceDelta) ? ` · +${pesos(option.PriceDelta)}` : ""}`
      ));
      return label;
    }));
  }

  function applyMenuAvailability() {
    menuItems.forEach(({ item, section, menuItem }) => {
      const available = menuItem.available;
      const badge = item.querySelector(".menu-badge");
      item.classList.toggle("menu-sold-out", !available);
      if (!menuItem.hasRecipe) {
        badge.className = "menu-badge sold-out";
        badge.textContent = "Needs recipe";
      } else if (!available) {
        badge.className = "menu-badge sold-out";
        badge.textContent = "Sold out";
      } else if (section.dataset.menuCategory === "Special Pizza Combo") {
        badge.className = "menu-badge promo";
        badge.textContent = "Shareable combo";
      } else if (/pepperoni|spicy/i.test(item.dataset.itemName)) {
        badge.className = "menu-badge spicy";
        badge.textContent = "Spicy";
      } else if (/tuna|corn|garden|mushroom|crab/i.test(item.dataset.itemName)) {
        badge.className = "menu-badge veggie";
        badge.textContent = /garden|mushroom|corn|tuna|crab/i.test(item.dataset.itemName) ? "Fresh" : "Vegetarian";
      } else {
        badge.className = "menu-badge";
        badge.textContent = "Best seller";
      }
      item.querySelectorAll(".add-order, .menu-buy-now").forEach((button) => {
        button.disabled = !catalogReady || !available;
      });
      const favoriteButton = item.querySelector(".favorite-toggle");
      if (favoriteButton) updateFavoriteButton(item, menuItem);
    });
  }

  const cravingKeywords = {
    cheesy: ["cheese", "cheesy", "mozzarella"],
    meaty: ["ham", "meat", "beef", "bacon", "sausage", "pepperoni", "pork"],
    veggie: ["vegetable", "veggie", "mushroom", "corn", "basil"],
    spicy: ["spicy", "pepperoni", "hot"]
  };
  const searchParams = new URLSearchParams(window.location.search);
  let selectedCraving = searchParams.get("craving")?.toLowerCase() || "";
  menuSearch.value = searchParams.get("search") || "";
  if (!Object.prototype.hasOwnProperty.call(cravingKeywords, selectedCraving)) selectedCraving = "";
  const results = document.querySelector("#menu-results");

  function filterMenu() {
    const query = menuSearch.value.trim().toLocaleLowerCase();
    const keywords = cravingKeywords[selectedCraving] || [];
    let visibleCount = 0;
    menuItems.forEach(({ item, section, searchText }) => {
      const matchesCategory = selectedCategory === "all" || section.dataset.menuCategory === selectedCategory;
      const matchesCraving = !keywords.length || keywords.some((keyword) => searchText.includes(keyword));
      const visible = matchesCategory && matchesCraving && searchText.includes(query);
      item.classList.toggle("hidden", !visible);
      if (visible) visibleCount += 1;
    });
    menuSections.forEach((section) => {
      section.classList.toggle("hidden", ![...section.querySelectorAll("article")].some((item) => !item.classList.contains("hidden")));
    });
    results.textContent = visibleCount
      ? `Showing ${visibleCount} menu item${visibleCount === 1 ? "" : "s"}${selectedCraving ? ` for ${selectedCraving} cravings` : ""}.`
      : "No menu items match your search.";
  }

  menuSearch.addEventListener("input", () => { selectedCraving = ""; filterMenu(); });
  categoryButtons.forEach((button) => {
    button.addEventListener("click", () => {
      selectedCategory = button.dataset.category;
      categoryButtons.forEach((categoryButton) => {
        const active = categoryButton === button;
        categoryButton.setAttribute("aria-pressed", String(active));
        categoryButton.classList.toggle("border-red-800", active);
        categoryButton.classList.toggle("bg-yellow-400", active);
        categoryButton.classList.toggle("text-red-900", active);
        categoryButton.classList.toggle("border-orange-100", !active);
        categoryButton.classList.toggle("bg-orange-50", !active);
        categoryButton.classList.toggle("text-stone-700", !active);
      });
      filterMenu();
    });
  });
  filterMenu();

  async function loadPageData() {
    const [databaseItems, stores, customizations] = await Promise.all([
      window.PizzaHausAPI.request("/api/menu-items"),
      window.PizzaHausAPI.request("/api/stores"),
      window.PizzaHausAPI.request("/api/menu-customizations")
    ]);
    loadCustomizationOptions(customizations);
    menuItems.forEach(({ item, menuItem }) => {
      const normalizedName = normalizeItemName(menuItem.name);
      const target = menuNameAliases[normalizedName] || normalizedName;
      const savedItem = databaseItems.find((candidate) => {
        const candidateName = normalizeItemName(candidate.ItemName);
        return candidateName === target || candidateName.includes(target) || target.includes(candidateName);
      });
      const price = item.querySelector("h2")?.parentElement.querySelector("span");
      if (!savedItem) {
        if (price) price.textContent = "Unavailable";
        return;
      }
      menuItem.MenuItemID = Number(savedItem.MenuItemID);
      menuItem.DatabaseName = savedItem.ItemName;
      menuItem.price = Number(savedItem.Price);
      menuItem.hasRecipe = savedItem.HasRecipe === true || Number(savedItem.HasRecipe) === 1;
      menuItem.available = savedItem.IsAvailable === true || Number(savedItem.IsAvailable) === 1;
      if (price) price.textContent = `P${menuItem.price.toFixed(2)}`;
      if (selectedItem === menuItem) updateBuyQuantity();
    });
    if (!Array.isArray(stores) || !stores.length) throw new Error("No pickup or delivery branches are available.");
    storeField.replaceChildren();
    stores.forEach((store) => {
      const option = document.createElement("option");
      option.value = String(store.StoreID);
      option.textContent = `${store.StoreName} — ${store.Location}`;
      option.dataset.storeName = store.StoreName;
      option.dataset.storeLocation = store.Location;
      storeField.append(option);
    });
    storeField.disabled = false;
    updateBranchDetails();
    catalogReady = true;
    applyMenuAvailability();

    const customerSession = getCustomerSession();
    if (!customerSession) {
      data.clearOrderCache();
      favorites = [];
      renderOrderHistory();
      renderFavorites();
      return;
    }

    customerNameField.value = customerNameField.value || customerSession.name;
    try {
      await migrateLegacyCustomerData(databaseItems, stores);
    } catch (error) {
      showStatus(error.message, true);
    }
    const results = await Promise.allSettled([
      data.loadCustomerOrders(),
      data.getFavorites(),
      restoreDraft()
    ]);
    if (results[0].status === "fulfilled") renderOrderHistory();
    else showStatus(results[0].reason.message, true);
    if (results[1].status === "fulfilled") {
      favorites = results[1].value;
      renderFavorites();
      menuItems.forEach(({ item, menuItem }) => updateFavoriteButton(item, menuItem));
    } else {
      showStatus(results[1].reason.message, true);
    }
    if (results[2].status === "rejected") showStatus(results[2].reason.message, true);
  }

  loadPageData().catch((error) => showStatus(error.message, true));

  document.querySelector("#show-favorites").addEventListener("click", () => favoritesPanel.classList.toggle("hidden"));
  storeField.addEventListener("change", () => {
    updateBranchDetails();
    persistDraft();
  });
  document.querySelector("[data-show-combos]").addEventListener("click", () => {
    categoryButtons.find((button) => button.dataset.category === "Special Pizza Combo").click();
    document.querySelector('[data-menu-category="Special Pizza Combo"]').scrollIntoView({ behavior: "smooth" });
  });
  document.querySelector("#decrease-quantity").addEventListener("click", () => {
    buyQuantity = Math.max(1, buyQuantity - 1);
    updateBuyQuantity();
  });
  document.querySelector("#increase-quantity").addEventListener("click", () => {
    buyQuantity += 1;
    updateBuyQuantity();
  });
  document.querySelectorAll("#custom-size, #custom-crust, input[name='extra-topping']").forEach((control) => {
    control.addEventListener("change", updateBuyQuantity);
  });
  document.querySelector("#confirm-order").addEventListener("click", () => {
    if (!requireCustomerLogin(document.querySelector("#menu-status"))) return;
    const options = {
      size: Number(document.querySelector("#custom-size").value),
      sizeExtra: optionExtra(document.querySelector("#custom-size")),
      crust: document.querySelector("#custom-crust").value,
      crustExtra: optionExtra(document.querySelector("#custom-crust")),
      toppings: [...document.querySelectorAll('input[name="extra-topping"]:checked')].map((input) => input.value)
    };
    addOrder(selectedItem, buyQuantity, options);
    setModalVisibility(buyModal, false);
    showStatus(`${buyQuantity} × ${selectedItem.name} added to your order.`);
    setModalVisibility(orderModal, true);
  });
  document.querySelector("#close-buy-modal").addEventListener("click", () => setModalVisibility(buyModal, false));
  document.querySelector("#open-order").addEventListener("click", () => setModalVisibility(orderModal, true));
  document.querySelector("#close-order-modal").addEventListener("click", () => setModalVisibility(orderModal, false));
  fulfillmentOptions.forEach((option) => option.addEventListener("change", () => {
    const isDelivery = document.querySelector('input[name="fulfillment"]:checked').value === "delivery";
    deliveryDetails.classList.toggle("hidden", !isDelivery);
    locationField.required = isDelivery;
    barangayField.required = isDelivery;
    persistDraft();
  }));
  fulfillmentOptions[0]?.dispatchEvent(new Event("change"));
  [customerNameField, phoneField, locationField, deliveryNotesField].forEach((field) => {
    field.addEventListener("input", persistDraft);
  });
  barangayField.addEventListener("change", persistDraft);

  document.querySelector("#order-list").addEventListener("click", (event) => {
    const button = event.target.closest(".remove-order");
    if (!button) return;
    const order = [...orders.values()][Number(button.dataset.orderIndex)];
    if (order) orders.delete([order.name, order.size, order.crust, ...order.toppings].join("|"));
    updateOrder(true);
  });

  document.querySelector("#place-order").addEventListener("click", async () => {
    const fulfillment = document.querySelector('input[name="fulfillment"]:checked').value;
    const deliveryStatus = document.querySelector("#delivery-status");
    if (!requireCustomerLogin(deliveryStatus)) return;
    const customerName = document.querySelector("#customer-name").value.trim();
    const phone = phoneField.value.trim();
    const location = locationField.value.trim();
    const barangay = barangayField.value;
    const deliveryNotes = document.querySelector("#delivery-notes").value.trim();
    const paymentMethod = paymentField.value;
    if (!customerName || !phone || (fulfillment === "delivery" && (!location || !barangay))) {
      deliveryStatus.textContent = "Enter your name and contact number; delivery orders also need a Sipocot barangay and house/street address.";
      deliveryStatus.classList.remove("hidden");
      (!customerName ? document.querySelector("#customer-name") : !phone ? phoneField : !barangay ? barangayField : locationField).focus();
      return;
    }

    const entries = [...orders.values()];
    if (!entries.length) return;
    const order = {
      StoreID: Number(storeField.value),
      CustomerName: customerName,
      ContactNumber: phone,
      PickupMethod: fulfillment === "pickup" ? "Pickup" : "Delivery",
      DeliveryLocation: fulfillment === "delivery" ? `${location}, Barangay ${barangay}, Sipocot, Camarines Sur` : "",
      Notes: deliveryNotes,
      PaymentMethod: paymentMethod,
      OrderItems: entries.map((entry) => ({
        ItemName: entry.name, Quantity: entry.quantity, Price: entry.unitPrice,
        Size: entry.size, Crust: entry.crust, Toppings: entry.toppings
      }))
    };
    let savedOrder;
    try {
      window.clearTimeout(draftSaveTimer);
      draftRevision += 1;
      await draftWriteQueue.catch(() => {});
      savedOrder = await data.createOrder(order);
    } catch (error) {
      deliveryStatus.textContent = error.message;
      deliveryStatus.classList.remove("hidden");
      return;
    }
    const reference = savedOrder.Reference;
    orders.clear();
    updateOrder();
    deliveryStatus.classList.add("hidden");
    document.querySelector("#place-order").classList.add("hidden");
    document.querySelector("#order-confirmation").classList.remove("hidden");
    document.querySelector("#order-confirmation").innerHTML = `
      <p class="font-bold text-emerald-800 dark:text-emerald-300">Order received</p>
      <p class="mt-2">Your reference number is <strong>${escapeHtml(reference)}</strong>.</p>
      <p class="mt-1 text-sm">Your order is saved in the database. ${escapeHtml(savedOrder.StoreName)} · ${escapeHtml(savedOrder.PickupMethod)} · ${escapeHtml(paymentMethod)}</p>
      <p class="mt-1 text-sm">${escapeHtml(savedOrder.PaymentStatus)}</p>
      `;
    document.querySelector("#order-modal-title").textContent = "Order confirmed";
    document.querySelector("#order-list").classList.add("hidden");
    document.querySelector("#order-total").parentElement.classList.add("hidden");
    document.querySelector("#delivery-details").classList.add("hidden");
    renderOrderHistory();
  });
  [buyModal, orderModal].forEach((modal) => modal.addEventListener("click", (event) => {
    if (event.target === modal) setModalVisibility(modal, false);
  }));
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      setModalVisibility(buyModal, false);
      setModalVisibility(orderModal, false);
    }
  });
  window.addEventListener("focus", () => {
    if (getCustomerSession()) {
      data.loadCustomerOrders().then(renderOrderHistory).catch((error) => showStatus(error.message, true));
    }
  });
}
