(function () {
  async function request(url, options) {
    let response;
    try {
      response = await fetch(url, {
        credentials: "same-origin",
        ...options,
        headers: {
          "Content-Type": "application/json",
          ...(options && options.headers)
        }
      });
    } catch (error) {
      console.error("PizzaHaus API is unreachable.", error);
      throw new Error("The PizzaHaus server could not be reached. Start the backend and try again.");
    }

    if (response.status === 204) return null;
    let result;
    try {
      result = await response.json();
    } catch (error) {
      console.error("PizzaHaus API returned an invalid response.", error);
      throw new Error("The server returned an invalid response. Try again later.");
    }
    if (!response.ok) throw new Error(result.error || "The request could not be completed.");
    return result;
  }

  window.PizzaHausAPI = { request };
})();
