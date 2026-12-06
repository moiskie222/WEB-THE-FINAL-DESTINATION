const schema = JSON.parse(document.querySelector("#admin-schema").textContent);

const nav = document.querySelector("#side-nav");
const sidebar = document.querySelector("#sidebar");
const overviewPanel = document.querySelector("#overview-panel");
const dataPanel = document.querySelector("#data-panel");
const supplierPanel = document.querySelector("#supplier-panel");
const dialog = document.querySelector("#record-dialog");
const deleteConfirmationDialog = document.querySelector("#delete-confirmation-dialog");
const form = document.querySelector("#record-form");
const notice = document.querySelector("#notice");
let records;
let activeTable = null;
let editingId = null;
let dialogTable = null;
let dialogLockedFields = {};
let selectedSupplierId = null;
let resolveDeleteConfirmation = null;
let searchTerm = "";
let customerOrdersError = null;
let noticeTimer = null;

async function loadRecords() {
  const data = await window.PizzaHausAPI.request("/api/admin/data");
  Object.keys(schema).forEach((table) => {
    if (!Array.isArray(data[table])) data[table] = [];
  });
  return data;
}

async function reloadAdminRecords() {
  records = await loadRecords();
  renderNav();
  if (activeTable === "Supplier" && selectedSupplierId !== null) {
    const supplier = records.Supplier.find((item) => String(item.SupplierID) === selectedSupplierId);
    if (supplier) renderSupplierDetails(supplier);
    else navigate("Supplier");
  } else if (activeTable) renderTable();
  else renderOverview();
}

function showNotice(message, isError) {
  const error = Boolean(isError);
  window.clearTimeout(noticeTimer);
  noticeTimer = null;
  notice.querySelector("[data-notice-icon]").textContent = error ? "!" : "✓";
  notice.querySelector("[data-notice-title]").textContent = error ? "Needs attention" : "Done!";
  notice.querySelector("[data-notice-message]").textContent = message;
  notice.classList.toggle("error", error);
  notice.setAttribute("role", error ? "alert" : "status");
  notice.setAttribute("aria-live", error ? "assertive" : "polite");
  notice.hidden = false;
  if (!error) noticeTimer = window.setTimeout(clearNotice, 5000);
}

function clearNotice() {
  window.clearTimeout(noticeTimer);
  noticeTimer = null;
  notice.hidden = true;
  notice.querySelector("[data-notice-icon]").textContent = "";
  notice.querySelector("[data-notice-title]").textContent = "";
  notice.querySelector("[data-notice-message]").textContent = "";
  notice.classList.remove("error");
  notice.setAttribute("role", "status");
  notice.setAttribute("aria-live", "polite");
}

function confirmRecordDeletion(record, table, id) {
  const displayFields = ["SupplierName", "StoreName", "ItemName", "IngredientName", "CustomerName", "Reference"];
  const displayField = displayFields.find((key) => record[key]);
  const recordName = displayField ? `“${record[displayField]}”` : `${singularLabel(table)} #${id}`;
  document.querySelector("#delete-confirmation-title").textContent = `Delete ${singularLabel(table)}?`;
  document.querySelector("#delete-confirmation-message").textContent =
    `Are you sure you want to delete ${recordName}? This action cannot be undone.`;
  return new Promise((resolve) => {
    resolveDeleteConfirmation = resolve;
    deleteConfirmationDialog.showModal();
  });
}

function finishDeleteConfirmation(confirmed) {
  if (!deleteConfirmationDialog.open) return;
  const resolve = resolveDeleteConfirmation;
  resolveDeleteConfirmation = null;
  deleteConfirmationDialog.close();
  if (resolve) resolve(confirmed);
}

function cloneTemplate(id) {
  const template = document.getElementById(id);
  if (!template || !template.content.firstElementChild) {
    throw new Error(`The "${id}" HTML template is missing.`);
  }
  return template.content.firstElementChild.cloneNode(true);
}

function singularLabel(table) {
  return schema[table].label.toLowerCase().replace(/ies$/, "y").replace(/s$/, "");
}

function isReadOnlyTable(table) {
  return table === "CustomerOrder" || (Object.prototype.hasOwnProperty.call(schema, table) && schema[table].readOnly === true);
}

function isSupplierManagedTable(table) {
  return table === "Delivery" || table === "InventoryTransaction";
}

function renderNav() {
  Object.entries(records).forEach(([key, rows]) => {
    const count = nav.querySelector(`[data-nav-count="${key}"]`);
    if (count) count.textContent = rows.length;
  });
  nav.querySelectorAll(".nav-link").forEach((link) =>
    link.classList.toggle("active", (link.dataset.table || null) === activeTable)
  );
}

nav.addEventListener("click", (event) => {
  const link = event.target.closest(".nav-link");
  if (!link) return;
  event.preventDefault();
  navigate(link.dataset.table || null);
  sidebar.classList.remove("open");
  document.querySelector("#mobile-menu").setAttribute("aria-expanded", "false");
});

overviewPanel.addEventListener("click", (event) => {
  const link = event.target.closest("[data-jump]");
  if (!link) return;
  event.preventDefault();
  navigate(link.dataset.jump);
});

function navigate(table) {
  if (isSupplierManagedTable(table)) table = "Supplier";
  selectedSupplierId = null;
  activeTable = table;
  searchTerm = "";
  document.querySelector("#table-search").value = "";
  clearNotice();
  const isOverview = !table;
  overviewPanel.hidden = !isOverview;
  dataPanel.hidden = isOverview;
  supplierPanel.hidden = true;
  document.querySelector("#add-record").hidden = isOverview || isReadOnlyTable(table);
  const pageTitle = isOverview ? "Overview" : schema[table].label;
  document.querySelector("#breadcrumb-current").textContent = pageTitle;
  document.querySelector("#page-title").textContent = pageTitle;
  document.querySelector("#page-subtitle").textContent = isOverview
    ? "A snapshot of your restaurant operations."
    : table === "CustomerOrder"
    ? "Customer orders saved in the database."
    : `Manage ${schema[table].label.toLowerCase()} and their related records.`;
  document.querySelector("#page-eyebrow").textContent = isOverview ? "PIZZAHAUS MANAGEMENT" : "DATA MANAGEMENT";
  nav.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", (link.dataset.table || null) === table));
  if (isOverview) renderOverview();
  else renderTable();
  window.location.hash = table || "overview";
}

function openSupplierDetails(id) {
  const supplier = records.Supplier.find((item) => String(item.SupplierID) === String(id));
  if (!supplier) {
    showNotice("That supplier could not be found. Refresh the list and try again.", true);
    return;
  }
  clearNotice();
  selectedSupplierId = String(supplier.SupplierID);
  overviewPanel.hidden = true;
  dataPanel.hidden = true;
  supplierPanel.hidden = false;
  document.querySelector("#add-record").hidden = true;
  document.querySelector("#breadcrumb-current").textContent = supplier.SupplierName || "Supplier";
  document.querySelector("#page-title").textContent = supplier.SupplierName || "Supplier";
  document.querySelector("#page-subtitle").textContent = "Manage this supplier's deliveries and their transactions.";
  document.querySelector("#page-eyebrow").textContent = "SUPPLIER MANAGEMENT";
  renderNav();
  renderSupplierDetails(supplier);
  window.location.hash = "Supplier";
}

function renderSupplierDetails(supplier) {
  document.querySelector("[data-supplier-name]").textContent = supplier.SupplierName || "Supplier";
  document.querySelector("[data-supplier-contact]").textContent = supplier.ContactInfo || "No contact information";
  document.querySelector("[data-supplier-address]").textContent = supplier.Address || "No address saved";

  const deliveryList = document.querySelector("#supplier-deliveries");
  const deliveries = records.Delivery.filter((delivery) =>
    String(delivery.SupplierID) === String(supplier.SupplierID)
  );
  if (!deliveries.length) {
    const empty = document.createElement("div");
    empty.className = "overview-card empty-state";
    empty.textContent = "No deliveries for this supplier yet. Use Add delivery to create one.";
    deliveryList.replaceChildren(empty);
    return;
  }

  const cards = deliveries.map((delivery) => {
    const card = cloneTemplate("supplier-delivery-template");
    const deliveryId = String(delivery.DeliveryID);
    card.dataset.deliveryId = deliveryId;
    card.querySelector("[data-delivery-id]").textContent = deliveryId;
    card.querySelector("[data-delivery-summary]").textContent = [
      delivery.DeliveryDate || "No date",
      delivery.StoreID ? `Store ${delivery.StoreID}` : "No store",
      `Quantity: ${delivery.TotalQuantity ?? "—"}`
    ].join(" · ");
    card.querySelector("[data-edit-delivery]").dataset.editDelivery = deliveryId;
    card.querySelector("[data-delete-delivery]").dataset.deleteDelivery = deliveryId;
    card.querySelector("[data-add-transaction]").dataset.addTransaction = deliveryId;

    const transactions = records.InventoryTransaction.filter((transaction) =>
      String(transaction.DeliveryID) === deliveryId
    );
    const rows = card.querySelector("[data-transaction-rows]");
    rows.replaceChildren(...transactions.map((transaction) => {
      const row = cloneTemplate("supplier-transaction-row-template");
      const ingredient = records.Ingredient.find((item) =>
        String(item.IngredientID) === String(transaction.IngredientID)
      );
      row.querySelector("[data-transaction-id]").textContent = transaction.TransactionID ?? "—";
      row.querySelector("[data-transaction-ingredient]").textContent =
        ingredient ? ingredient.IngredientName : transaction.IngredientID ?? "—";
      row.querySelector("[data-transaction-type]").textContent = transaction.TransactionType || "—";
      row.querySelector("[data-transaction-quantity]").textContent = transaction.Quantity ?? "—";
      row.querySelector("[data-transaction-date]").textContent = transaction.TransactionDate || "—";
      row.querySelector("[data-edit-transaction]").dataset.editTransaction = transaction.TransactionID;
      row.querySelector("[data-delete-transaction]").dataset.deleteTransaction = transaction.TransactionID;
      row.querySelector("[data-edit-transaction]").hidden = true;
      row.querySelector("[data-delete-transaction]").hidden = true;
      return row;
    }));
    card.querySelector("[data-empty-transactions]").hidden = transactions.length > 0;
    return card;
  });
  deliveryList.replaceChildren(...cards);
}

function renderOverview() {
  const orderSales = records.CustomerOrder.reduce((sum, order) => sum + Number(order.Total || 0), 0);
  const manilaDateParts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Manila",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const today = `${manilaDateParts.find((part) => part.type === "year").value}-${manilaDateParts.find((part) => part.type === "month").value}-${manilaDateParts.find((part) => part.type === "day").value}`;
  const ordersToday = customerOrdersError
    ? "Unavailable"
    : records.CustomerOrder.filter((order) => String(order.OrderDateTime || "").slice(0, 10) === today).length;
  const metrics = [
    ["Orders today", ordersToday, customerOrdersError ? "Customer orders could not be loaded" : "From the database", "▣"],
    ["Order value", customerOrdersError ? "Unavailable" : `₱${orderSales.toFixed(2)}`, "From the database", "₱"]
  ];
  const orders = customerOrdersError ? [] : [...records.CustomerOrder].sort((a, b) => String(b.OrderDateTime).localeCompare(String(a.OrderDateTime))).slice(0, 5);
  const metricsGrid = document.querySelector("#overview-metrics");
  metricsGrid.replaceChildren(...metrics.map(([label, value, hint, icon]) => {
    const card = cloneTemplate("metric-card-template");
    card.querySelector("[data-metric-label]").textContent = label;
    card.querySelector("[data-metric-value]").textContent = value;
    card.querySelector("[data-metric-hint]").textContent = hint;
    card.querySelector("[data-metric-icon]").textContent = icon;
    return card;
  }));

  const orderRows = document.querySelector("#recent-order-rows");
  orderRows.replaceChildren();
  if (!orders.length) {
    const emptyRow = cloneTemplate("empty-table-row-template");
    emptyRow.querySelector("[data-empty-table]").colSpan = 5;
    emptyRow.querySelector("[data-empty-table]").textContent = customerOrdersError
      ? "Customer orders could not be loaded."
      : "No customer orders in the database yet.";
    orderRows.append(emptyRow);
  } else {
    orders.forEach((order) => {
      const row = cloneTemplate("recent-order-row-template");
      row.querySelector("[data-order-reference]").textContent = order.Reference || order.OrderID;
      row.querySelector("[data-order-customer]").textContent = order.CustomerName || "—";
      row.querySelector("[data-order-date]").textContent = order.OrderDateTime || "—";
      row.querySelector("[data-order-store]").textContent = order.StoreName || order.StoreID || "—";
      row.querySelector("[data-order-method]").textContent = order.PickupMethod || "—";
      row.querySelector("[data-order-status]").append(renderStatusChip(order.Status || "Received"));
      orderRows.append(row);
    });
  }

  const stores = document.querySelector("#overview-stores");
  stores.replaceChildren();
  if (!records.Store.length) {
    const emptyState = document.createElement("div");
    emptyState.className = "empty-state";
    emptyState.textContent = "No stores yet.";
    stores.append(emptyState);
  } else {
    records.Store.forEach((store) => {
      const row = cloneTemplate("overview-store-row-template");
      row.querySelector("[data-store-name]").textContent = store.StoreName || "—";
      row.querySelector("[data-store-location]").textContent = store.Location || "—";
      row.querySelector("[data-store-hours]").textContent = store.OperatingHours || "—";
      stores.append(row);
    });
  }
}

function renderOrderItemsCell(order) {
  const items = Array.isArray(order.OrderItems) ? order.OrderItems : [];
  if (!items.length) {
    const empty = document.createElement("span");
    empty.className = "muted-copy";
    empty.textContent = "No items";
    return empty;
  }

  const total = Number(order.Total || items.reduce((sum, item) =>
    sum + Number(item.Quantity || 0) * Number(item.Price || 0), 0));
  const summary = cloneTemplate("order-items-template");
  const itemList = summary.querySelector("[data-order-items]");
  items.forEach((item) => {
    const toppings = Array.isArray(item.Toppings)
      ? item.Toppings.join(", ")
      : item.Toppings;
    const options = [
      item.Size ? `${item.Size} in` : "",
      item.Crust || "",
      toppings ? `Toppings: ${toppings}` : ""
    ].filter(Boolean).join(" · ");
    const row = cloneTemplate("order-item-template");
    row.querySelector("[data-order-item]").textContent =
      `${item.Quantity ?? "—"} × ${item.ItemName || "—"} · ₱${Number(item.Price || 0).toFixed(2)}`;
    const optionsElement = row.querySelector("[data-order-options]");
    optionsElement.textContent = options;
    optionsElement.hidden = !options;
    itemList.append(row);
  });
  summary.querySelector("[data-order-total]").textContent = `Order total: ₱${total.toFixed(2)}`;
  return summary;
}

function renderTable() {
  const config = schema[activeTable];
  const hasOrderItems = activeTable === "CustomerOrder";
  const readOnly = isReadOnlyTable(activeTable) || activeTable === "InventoryTransaction";
  const visibleColumnCount = config.fields.length + (hasOrderItems ? 1 : 0) + (readOnly ? 0 : 1);
  document.querySelector("#table-title").textContent = config.label;
  const headerRow = document.createElement("tr");
  config.fields.forEach(([key, type, label]) => {
    const header = document.createElement("th");
    header.textContent = label;
    if (shouldCenterField(key, type)) header.classList.add("centered-column");
    headerRow.append(header);
  });
  if (hasOrderItems) {
    const header = document.createElement("th");
    header.textContent = "ORDER ITEMS";
    headerRow.append(header);
  }
  if (!readOnly) {
    const header = document.createElement("th");
    header.className = "actions-cell";
    header.textContent = "ACTIONS";
    headerRow.append(header);
  }
  document.querySelector("#table-head").replaceChildren(headerRow);
  const body = document.querySelector("#table-body");
  if ((hasOrderItems || activeTable === "OrderDetails") && customerOrdersError) {
    document.querySelector("#record-count").textContent = "Unavailable";
    document.querySelector("#table-summary").textContent = "Customer order data could not be loaded.";
    const errorRow = cloneTemplate("empty-table-row-template");
    errorRow.querySelector("[data-empty-table]").colSpan = visibleColumnCount;
    errorRow.querySelector("[data-empty-table]").textContent = customerOrdersError.message;
    body.replaceChildren(errorRow);
    return;
  }
  const filtered = records[activeTable].filter((record) => {
    const matchesRecord = Object.values(record).some((value) => String(value ?? "").toLowerCase().includes(searchTerm));
    const matchesOrderItems = hasOrderItems && Array.isArray(record.OrderItems)
      && record.OrderItems.some((item) =>
        Object.values(item).some((value) => String(value ?? "").toLowerCase().includes(searchTerm))
      );
    const menuItem = activeTable === "OrderDetails"
      ? records.MenuItem.find((item) => String(item.MenuItemID) === String(record.MenuItemID))
      : null;
    const matchesMenuItem = menuItem && String(menuItem.ItemName || "").toLowerCase().includes(searchTerm);
    return matchesRecord || matchesOrderItems || matchesMenuItem;
  });
  document.querySelector("#record-count").textContent = `${filtered.length} ${filtered.length === 1 ? "record" : "records"}`;
  document.querySelector("#table-summary").textContent = `${filtered.length} of ${records[activeTable].length} records`;
  if (!filtered.length) {
    const emptyRow = cloneTemplate("empty-table-row-template");
    emptyRow.querySelector("[data-empty-table]").colSpan = visibleColumnCount;
    emptyRow.querySelector("[data-empty-table]").textContent = "No matching records found.";
    body.replaceChildren(emptyRow);
  } else {
    const rows = filtered.map((record) => {
      const row = cloneTemplate("data-row-template");
      config.fields.forEach(([key, type]) => {
        const cell = document.createElement("td");
        if (shouldCenterField(key, type)) cell.classList.add("centered-column");
        const value = renderTableCell(record, key);
        if (value instanceof Node) cell.append(value);
        else cell.textContent = value;
        row.append(cell);
      });
      if (hasOrderItems) {
        const cell = document.createElement("td");
        cell.append(renderOrderItemsCell(record));
        row.append(cell);
      }
      if (!readOnly) {
        const actions = cloneTemplate("table-actions-template");
        const openSupplierButton = actions.querySelector("[data-open-supplier]");
        openSupplierButton.hidden = activeTable !== "Supplier";
        if (activeTable === "Supplier") openSupplierButton.dataset.openSupplier = record[config.id];
        actions.querySelector("[data-edit]").dataset.edit = record[config.id];
        actions.querySelector("[data-delete]").dataset.delete = record[config.id];
        row.append(actions);
      }
      return row;
    });
    body.replaceChildren(...rows);
  }

  body.querySelectorAll("[data-edit]").forEach((button) =>
    button.addEventListener("click", () => openDialog(button.dataset.edit))
  );
  body.querySelectorAll("[data-delete]").forEach((button) =>
    button.addEventListener("click", () => deleteRecord(button.dataset.delete))
  );
  body.querySelectorAll("[data-open-supplier]").forEach((button) =>
    button.addEventListener("click", () => openSupplierDetails(button.dataset.openSupplier))
  );
}

function shouldCenterField(key, type) {
  return activeTable === "Supplier" || type === "number" || type === "date" || type === "tel" ||
    /(?:ID|Status|Date(?:Time)?)$/i.test(key);
}

function statusTone(value) {
  const status = String(value ?? "").toLowerCase();
  if (/\b(resolved|closed|complete|completed|received|active)\b/.test(status)) return "success";
  if (/pending|progress|preparing|processing/.test(status)) return "warning";
  if (/cancel|reject|failed|overdue|low/.test(status)) return "danger";
  return "neutral";
}

function renderStatusChip(value) {
  const chip = cloneTemplate("status-chip-template");
  chip.classList.add(statusTone(value));
  chip.textContent = value || "—";
  return chip;
}

function renderTableCell(record, key) {
  if (/status$/i.test(key)) return renderStatusChip(record[key]);
  if (activeTable === "OrderDetails" && key === "MenuItemID") {
    const menuItem = records.MenuItem.find((item) => String(item.MenuItemID) === String(record.MenuItemID));
    return menuItem ? `${record[key]} · ${menuItem.ItemName}` : String(record[key] ?? "—");
  }
  if (["Price", "Total", "TotalSales"].includes(key)) {
    const amount = Number(record[key]);
    return record[key] !== null && record[key] !== undefined && record[key] !== "" && Number.isFinite(amount)
      ? `₱${amount.toFixed(2)}`
      : String(record[key] ?? "—");
  }
  return String(record[key] ?? "—");
}

function openDialog(id, table, lockedFields) {
  const targetTable = table || activeTable;
  if (isReadOnlyTable(targetTable)) {
    showNotice("This data is read-only in admin.", true);
    return;
  }
  dialogTable = targetTable;
  dialogLockedFields = lockedFields || {};
  editingId = id === undefined ? null : String(id);
  const config = schema[dialogTable];
  const record = editingId === null
    ? { [config.id]: nextId(dialogTable), ...dialogLockedFields }
    : records[dialogTable].find((item) => String(item[config.id]) === editingId);
  if (!record) {
    showNotice("That record could not be found. Refresh the table and try again.", true);
    return;
  }
  document.querySelector("#dialog-title").textContent = `${editingId === null ? "Add" : "Edit"} ${singularLabel(dialogTable)}`;
  const formFields = document.querySelector("#form-fields");
  formFields.replaceChildren();
  config.fields.forEach(([key, type, label, options]) => {
    const required = key === config.id || key === "IsActive" || (dialogTable === "MenuCustomizationOption" && ["OptionType", "PriceDelta"].includes(key)) ||
      (key.endsWith("Name") && key !== "ManagerName") || key === "ItemName" || key === "Description" ||
      Object.prototype.hasOwnProperty.call(dialogLockedFields, key);
    const inputId = `field-${key}`;
    const value = record[key] ?? "";
    const field = cloneTemplate(type === "textarea" ? "field-textarea-template" : "field-input-template");
    const fieldLabel = field.querySelector("[data-field-label]");
    const control = field.querySelector("[data-field-control]");
    fieldLabel.htmlFor = inputId;
    fieldLabel.textContent = `${label}${required ? " *" : ""}`;
    control.id = inputId;
    control.name = key;
    control.required = required;
    control.disabled = (key === config.id && editingId !== null) ||
      Object.prototype.hasOwnProperty.call(dialogLockedFields, key);
    if (type === "textarea") control.value = value;
    else {
      control.type = type;
      control.value = value;
      Object.entries(options || {}).forEach(([name, option]) => control.setAttribute(name, option));
    }
    formFields.append(field);
  });
  dialog.showModal();
  const firstEditable = dialog.querySelector("input:not(:disabled), textarea:not(:disabled)");
  if (firstEditable) firstEditable.focus();
}

function nextId(table) {
  const key = schema[table].id;
  return records[table].reduce((max, record) => Math.max(max, Number(record[key]) || 0), 0) + 1;
}

async function deleteRecord(id, table) {
  const targetTable = table || activeTable;
  if (isReadOnlyTable(targetTable)) {
    showNotice("This data is read-only in admin.", true);
    return;
  }
  if (targetTable === "Supplier" && records.Delivery.some((delivery) => String(delivery.SupplierID) === String(id))) {
    showNotice("This supplier has deliveries. Remove or reassign those deliveries before deleting the supplier.", true);
    return;
  }
  if (targetTable === "Delivery" && records.InventoryTransaction.some((transaction) => String(transaction.DeliveryID) === String(id))) {
    showNotice("This delivery has transactions. Delete those transactions before deleting the delivery.", true);
    return;
  }
  const config = schema[targetTable];
  const record = records[targetTable].find((item) => String(item[config.id]) === String(id));
  if (!record) return;
  const confirmed = await confirmRecordDeletion(record, targetTable, id);
  if (!confirmed) return;
  if (!records[targetTable].some((item) => String(item[config.id]) === String(id))) {
    showNotice("This record is no longer available. Refresh the list and try again.", true);
    return;
  }
  try {
    await window.PizzaHausAPI.request(`/api/admin/${encodeURIComponent(targetTable)}/${encodeURIComponent(id)}`, {
      method: "DELETE"
    });
    await reloadAdminRecords();
    showNotice("Record deleted.");
  } catch (error) {
    showNotice(error.message, true);
  }
}

document.querySelector("#table-search").addEventListener("input", (event) => {
  searchTerm = event.target.value.trim().toLowerCase();
  renderTable();
});

notice.querySelector(".notice-dismiss").addEventListener("click", clearNotice);
deleteConfirmationDialog.querySelector("[data-cancel-delete]").addEventListener("click", () =>
  finishDeleteConfirmation(false)
);
deleteConfirmationDialog.querySelector("[data-confirm-delete]").addEventListener("click", () =>
  finishDeleteConfirmation(true)
);
deleteConfirmationDialog.addEventListener("cancel", (event) => {
  event.preventDefault();
  finishDeleteConfirmation(false);
});

supplierPanel.addEventListener("click", (event) => {
  const button = event.target.closest("button");
  if (!button) return;
  if (button.hasAttribute("data-back-suppliers")) {
    navigate("Supplier");
    return;
  }
  const supplier = records.Supplier.find((item) => String(item.SupplierID) === selectedSupplierId);
  if (!supplier) {
    showNotice("The selected supplier could not be found. Return to the supplier list and try again.", true);
    return;
  }
  if (button.hasAttribute("data-add-delivery")) {
    openDialog(undefined, "Delivery", { SupplierID: supplier.SupplierID });
    return;
  }
  if (button.hasAttribute("data-add-transaction")) {
    openDialog(undefined, "InventoryTransaction", { DeliveryID: Number(button.dataset.addTransaction) });
    return;
  }
  if (button.hasAttribute("data-edit-delivery")) {
    openDialog(button.dataset.editDelivery, "Delivery", { SupplierID: supplier.SupplierID });
    return;
  }
  if (button.hasAttribute("data-delete-delivery")) {
    deleteRecord(button.dataset.deleteDelivery, "Delivery");
    return;
  }
  const deliveryCard = button.closest(".supplier-delivery-card");
  const deliveryId = deliveryCard ? deliveryCard.dataset.deliveryId : "";
  if (button.hasAttribute("data-edit-transaction")) {
    openDialog(button.dataset.editTransaction, "InventoryTransaction", { DeliveryID: Number(deliveryId) });
    return;
  }
  if (button.hasAttribute("data-delete-transaction")) {
    deleteRecord(button.dataset.deleteTransaction, "InventoryTransaction");
  }
});

document.querySelector("#add-record").addEventListener("click", () => openDialog());
document.querySelector("#close-dialog").addEventListener("click", () => dialog.close());
document.querySelector("#cancel-dialog").addEventListener("click", () => dialog.close());
const staffAccountDialog = document.querySelector("#staff-account-dialog");
const staffAccountForm = document.querySelector("#staff-account-form");
const staffAccountError = document.querySelector("#staff-account-error");
document.querySelector("#add-staff-account").addEventListener("click", () => {
  staffAccountError.hidden = true;
  staffAccountDialog.showModal();
});
document.querySelector("#close-staff-account").addEventListener("click", () => staffAccountDialog.close());
document.querySelector("#cancel-staff-account").addEventListener("click", () => staffAccountDialog.close());
staffAccountForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  staffAccountError.hidden = true;
  const values = Object.fromEntries(new FormData(staffAccountForm).entries());
  try {
    await window.PizzaHausAPI.request("/api/accounts", {
      method: "POST",
      body: JSON.stringify(values)
    });
    staffAccountForm.reset();
    staffAccountDialog.close();
    showNotice(`${values.role === "admin" ? "Administrator" : "Staff"} account created in the database.`);
  } catch (error) {
    staffAccountError.textContent = error.message;
    staffAccountError.hidden = false;
  }
});
document.querySelector("#mobile-menu").addEventListener("click", (event) => {
  const open = sidebar.classList.toggle("open");
  event.currentTarget.setAttribute("aria-expanded", String(open));
});
document.querySelector("#sidebar-collapse").addEventListener("click", (event) => {
  const collapsed = document.documentElement.classList.toggle("sidebar-collapsed");
  event.currentTarget.setAttribute("aria-pressed", String(collapsed));
  event.currentTarget.setAttribute("aria-label", collapsed ? "Expand sidebar" : "Collapse sidebar");
  event.currentTarget.textContent = collapsed ? "⇥" : "⇤";
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const table = dialogTable || activeTable;
  if (!table) return;
  if (isReadOnlyTable(table)) {
    showNotice("This data is read-only in admin.", true);
    return;
  }
  const config = schema[table];
  const values = Object.fromEntries(new FormData(form).entries());
  Object.assign(values, dialogLockedFields);
  config.fields.forEach(([key, type]) => {
    if (type === "number" && Object.prototype.hasOwnProperty.call(values, key) && values[key] !== "") {
      values[key] = Number(values[key]);
    }
  });

  const wasEditing = editingId !== null;
  try {
    const url = wasEditing
      ? `/api/admin/${encodeURIComponent(table)}/${encodeURIComponent(editingId)}`
      : `/api/admin/${encodeURIComponent(table)}`;
    await window.PizzaHausAPI.request(url, {
      method: wasEditing ? "PUT" : "POST",
      body: JSON.stringify(values)
    });
    await reloadAdminRecords();
  } catch (error) {
    showNotice(error.message, true);
    return;
  }
  dialog.close();
  dialogTable = null;
  dialogLockedFields = {};
  showNotice(wasEditing ? "Record updated." : "Record added.");
});

window.addEventListener("hashchange", () => {
  const table = decodeURIComponent(window.location.hash.slice(1));
  const nextTable = isSupplierManagedTable(table)
    ? "Supplier"
    : Object.prototype.hasOwnProperty.call(schema, table) ? table : null;
  if (nextTable !== activeTable || isSupplierManagedTable(table)) navigate(nextTable);
});

window.addEventListener("focus", () => {
  if (records) reloadAdminRecords().catch((error) => showNotice(error.message, true));
});

async function initializeAdmin() {
  try {
    records = await loadRecords();
    renderNav();
    const requestedTable = decodeURIComponent(window.location.hash.slice(1));
    const initialTable = isSupplierManagedTable(requestedTable)
      ? "Supplier"
      : Object.prototype.hasOwnProperty.call(schema, requestedTable)
      ? requestedTable
      : null;
    navigate(initialTable);
  } catch (error) {
    showNotice(error.message, true);
  }
}

initializeAdmin();