(function () {
  let orderCache = [];

  function cacheOrders(orders) {
    orderCache = orders;
    return orderCache;
  }

  function getOrders() {
    return orderCache.slice();
  }

  function clearOrderCache() {
    orderCache = [];
  }

  async function loadCustomerOrders() {
    return cacheOrders(await window.PizzaHausAPI.request("/api/orders/mine"));
  }

  async function getStaffOrders() {
    return cacheOrders(await window.PizzaHausAPI.request("/api/orders"));
  }

  async function createOrder(order) {
    const session = JSON.parse(sessionStorage.getItem("pizzahaus-customer-session-v1") || "null");
    if (!session || session.role !== "customer") {
      throw new Error("Sign in to your customer account before placing an order.");
    }
    const savedOrder = await window.PizzaHausAPI.request("/api/orders", {
      method: "POST",
      body: JSON.stringify({
        customerName: order.CustomerName,
        contactNumber: order.ContactNumber,
        pickupMethod: order.PickupMethod,
        storeId: order.StoreID,
        deliveryLocation: order.DeliveryLocation,
        notes: order.Notes,
        paymentMethod: order.PaymentMethod,
        items: order.OrderItems
      })
    });
    cacheOrders([savedOrder, ...getOrders().filter((entry) => entry.OrderID !== savedOrder.OrderID)]);
    return savedOrder;
  }

  async function updateOrderStatus(orderId, status) {
    const savedOrder = await window.PizzaHausAPI.request(`/api/orders/${encodeURIComponent(orderId)}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status })
    });
    cacheOrders(getOrders().map((order) => order.OrderID === savedOrder.OrderID ? savedOrder : order));
    return savedOrder;
  }

  async function getDraft() {
    const result = await window.PizzaHausAPI.request("/api/customer/cart-draft");
    return result.draft;
  }

  async function saveDraft(draft) {
    await window.PizzaHausAPI.request("/api/customer/cart-draft", {
      method: "PUT",
      body: JSON.stringify(draft)
    });
  }

  async function clearDraft() {
    await window.PizzaHausAPI.request("/api/customer/cart-draft", { method: "DELETE" });
  }

  async function getFavorites() {
    return window.PizzaHausAPI.request("/api/customer/favorites");
  }

  async function saveFavorites(menuItemIds) {
    return window.PizzaHausAPI.request("/api/customer/favorites", {
      method: "PUT",
      body: JSON.stringify({ menuItemIds })
    });
  }

  window.PizzaHausData = {
    getOrders,
    clearOrderCache,
    loadCustomerOrders,
    getStaffOrders,
    createOrder,
    updateOrderStatus,
    getDraft,
    saveDraft,
    clearDraft,
    getFavorites,
    saveFavorites
  };
})();
