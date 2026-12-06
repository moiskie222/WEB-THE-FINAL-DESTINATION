import "dotenv/config";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import rateLimit from "express-rate-limit";
import mysql from "mysql2/promise";
import { passwordHash, verifyPassword } from "./password.js";

const app = express();
const port = Number(process.env.PORT || 3000);
const sessionSecret = process.env.SESSION_SECRET;
const sessionDurationSeconds = 8 * 60 * 60;
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

if (!sessionSecret || sessionSecret.length < 32 || /replace|example|change.?me/i.test(sessionSecret)) {
  throw new Error("Set SESSION_SECRET to a private random value of at least 32 characters.");
}
if (!process.env.MYSQL_USER || !process.env.MYSQL_PASSWORD) {
  throw new Error("Set MYSQL_USER and MYSQL_PASSWORD in api/.env.");
}

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER,
  password: process.env.MYSQL_PASSWORD,
  database: process.env.MYSQL_DATABASE || "PizzaHouseDB",
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
  decimalNumbers: true,
  timezone: "Z"
});

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

function apiError(status, message) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function requireText(value, label, maxLength) {
  if (typeof value !== "string" || !value.trim() || value.trim().length > maxLength) {
    throw apiError(400, `${label} is required and must be at most ${maxLength} characters.`);
  }
  return value.trim();
}

function normalizePhone(value) {
  const phone = value.replace(/\D/g, "");
  if (!/^\d{7,15}$/.test(phone)) {
    throw apiError(400, "Enter a phone number containing 7 to 15 digits.");
  }
  return phone;
}

function setSessionCookie(res, user) {
  const data = Buffer.from(JSON.stringify({
    id: user.id,
    role: user.role,
    name: user.name,
    email: user.email,
    expiresAt: Math.floor(Date.now() / 1000) + sessionDurationSeconds
  })).toString("base64url");
  const signature = crypto.createHmac("sha256", sessionSecret).update(data).digest("base64url");
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie",
    `pizzahaus_session=${data}.${signature}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${sessionDurationSeconds}${secure}`);
}

function clearSessionCookie(res) {
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie", `pizzahaus_session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0${secure}`);
}

function sessionFromRequest(req) {
  const cookies = Object.fromEntries((req.headers.cookie || "").split(";").map((part) => {
    const index = part.indexOf("=");
    return index < 0 ? ["", ""] : [part.slice(0, index).trim(), part.slice(index + 1).trim()];
  }).filter(([key]) => key));
  const [payload, signature] = (cookies.pizzahaus_session || "").split(".");
  if (!payload || !signature) return null;
  const expected = crypto.createHmac("sha256", sessionSecret).update(payload).digest();
  const actual = Buffer.from(signature, "base64url");
  if (actual.length !== expected.length || !crypto.timingSafeEqual(expected, actual)) return null;
  try {
    const user = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    return user.expiresAt > Math.floor(Date.now() / 1000) ? user : null;
  } catch {
    return null;
  }
}

function requireSession(...roles) {
  return (req, _res, next) => {
    const session = sessionFromRequest(req);
    if (!session) return next(apiError(401, "Sign in to continue."));
    if (roles.length && !roles.includes(session.role)) {
      return next(apiError(403, "You do not have permission to perform this action."));
    }
    req.session = session;
    next();
  };
}

function isLocalRequest(req) {
  const address = (req.socket.remoteAddress || "").toLowerCase();
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many sign-in attempts. Wait a few minutes and try again." }
});

const tableConfig = {
  MenuItem: { id: "MenuItemID", columns: ["ItemName", "Price"] },
  Store: { id: "StoreID", columns: ["StoreName", "Location", "OperatingHours", "ManagerName"] },
  Ingredient: { id: "IngredientID", columns: ["IngredientName", "UnitMeasure", "CurrentStock", "ReorderLevel"] },
  Supplier: { id: "SupplierID", columns: ["SupplierName", "ContactInfo", "Address"] },
  Delivery: { id: "DeliveryID", columns: ["SupplierID", "StoreID", "StaffID", "DeliveryDate", "TotalQuantity"] },
  InventoryTransaction: { id: "TransactionID", columns: ["IngredientID", "DeliveryID", "OrderID", "TransactionType", "Quantity", "TransactionDate"] },
  QualityIssue: { id: "IssueID", columns: ["OrderID", "Description", "DateReported", "ResolutionStatus"] },
  DailyReport: { id: "ReportID", columns: ["StoreID", "StaffID", "ReportDate", "TotalSales", "TotalOrders"] },
  MenuCustomizationOption: { id: "OptionID", columns: ["OptionType", "OptionName", "PriceDelta", "IsActive"] }
};

function staffRole(role) {
  return ["manager", "clerk", "staff"].includes(role) ? "clerk" : null;
}

const menuNameAliases = {
  "ham cheese": "ham and cheese",
  "pork floss": "porkfloss",
  "pizza haus special": "pizzahaus special",
  "cheese burger": "cheeseburger",
  "combo a": "regular ham and cheese and 1 5 coke",
  "combo b": "regular ham and cheese and hawaiian and 1 5 coke"
};
const normalizeMenuName = (value) => value.toLowerCase().replace(/&/g, " and ")
  .replace(/[^a-z0-9]+/g, " ").trim().replace(/\s+/g, " ");

function findMenuItem(items, name) {
  const normalized = normalizeMenuName(name);
  const target = menuNameAliases[normalized] || normalized;
  return items.find((item) => {
    const candidate = normalizeMenuName(item.ItemName);
    return candidate === target || candidate.includes(target) || target.includes(candidate);
  });
}

async function getOrders(connection, accountId) {
  const args = [];
  const filter = accountId === undefined ? "" : "WHERE co.CustomerAccountID = ?";
  if (accountId !== undefined) args.push(accountId);
  const [rows] = await connection.execute(
    `SELECT co.OrderID, co.Reference, co.CustomerName, co.ContactNumber, co.PickupMethod,
            co.OrderDateTime, co.StoreID, s.StoreName, co.DeliveryLocation, co.Notes,
            co.PaymentMethod, co.PaymentStatus, co.Status, co.CustomerAccountID
       FROM CustomerOrder co JOIN Store s ON s.StoreID = co.StoreID ${filter}
      ORDER BY co.OrderDateTime DESC, co.OrderID DESC`,
    args
  );
  for (const order of rows) {
    const [items] = await connection.execute(
      `SELECT od.OrderDetailID, od.OrderID, od.MenuItemID, mi.ItemName,
              od.Quantity, od.Price, od.SizeInches AS Size, od.Crust, od.Toppings
         FROM OrderDetails od JOIN MenuItem mi ON mi.MenuItemID = od.MenuItemID
        WHERE od.OrderID = ?`,
      [order.OrderID]
    );
    items.forEach((item) => {
      if (typeof item.Toppings === "string") item.Toppings = JSON.parse(item.Toppings);
      if (!Array.isArray(item.Toppings)) item.Toppings = [];
    });
    order.OrderItems = items;
    order.Total = items.reduce((total, item) => total + item.Quantity * item.Price, 0);
  }
  return rows;
}

function requireCustomerCartDraft(value) {
  if (!value || typeof value !== "object" || Array.isArray(value) ||
      !Array.isArray(value.items) || value.items.length > 30) {
    throw apiError(400, "The saved cart has an invalid format.");
  }
  const items = value.items.map((item) => {
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      throw apiError(400, "Each saved cart item must be an object.");
    }
    const size = Number(item.size);
    const quantity = Number(item.quantity);
    const crust = item.crust;
    const toppings = item.toppings;
    if (!Number.isInteger(size) || size < 1 || size > 30 || !Number.isInteger(quantity) || quantity < 1 || quantity > 99 ||
        typeof crust !== "string" || !crust.trim() || crust.length > 30 ||
        !Array.isArray(toppings) || toppings.length > 3 ||
        toppings.some((topping) => typeof topping !== "string" || !topping.trim() || topping.length > 50) ||
        new Set(toppings).size !== toppings.length) {
      throw apiError(400, "A saved cart item has invalid customization or quantity.");
    }
    return { name: requireText(item.name, "Menu item", 100), size, crust, toppings, quantity };
  });
  const fulfillment = value.fulfillment;
  if (fulfillment !== "pickup" && fulfillment !== "delivery") {
    throw apiError(400, "Choose pickup or delivery for your saved cart.");
  }
  const storeId = Number(value.storeId);
  if (!Number.isInteger(storeId) || storeId < 1) throw apiError(400, "Select a valid store.");
  return {
    items,
    customerName: typeof value.customerName === "string" ? value.customerName.trim().slice(0, 100) : "",
    phone: typeof value.phone === "string" ? value.phone.trim().slice(0, 50) : "",
    fulfillment,
    location: typeof value.location === "string" ? value.location.trim().slice(0, 255) : "",
    barangay: typeof value.barangay === "string" ? value.barangay.trim().slice(0, 100) : "",
    notes: typeof value.notes === "string" ? value.notes.trim().slice(0, 2000) : "",
    storeId
  };
}

function validateMenuCustomization(table, body, creating) {
  if (table !== "MenuCustomizationOption") return;
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw apiError(400, "Provide valid customization details.");
  }
  if (creating) {
    requireText(body.OptionType, "Customization type", 20);
    requireText(body.OptionName, "Option name", 50);
    if (body.PriceDelta === undefined || body.IsActive === undefined) {
      throw apiError(400, "Provide an additional price and active status.");
    }
  }
  if (body.OptionType !== undefined && !["size", "crust", "topping"].includes(body.OptionType)) {
    throw apiError(400, "Customization type must be size, crust, or topping.");
  }
  if (body.OptionName !== undefined) {
    const name = requireText(body.OptionName, "Option name", 50);
    const type = body.OptionType;
    if (type === "size" && (!Number.isInteger(Number(name)) || Number(name) < 1 || Number(name) > 30)) {
      throw apiError(400, "Size option names must be whole inches between 1 and 30.");
    }
  }
  if (body.PriceDelta !== undefined && (!Number.isFinite(Number(body.PriceDelta)) || Number(body.PriceDelta) < 0)) {
    throw apiError(400, "Additional price must be a non-negative number.");
  }
  if (body.IsActive !== undefined && ![0, 1, "0", "1", true, false].includes(body.IsActive)) {
    throw apiError(400, "Active must be 1 or 0.");
  }
}

function requireMenuRecipeLines(value) {
  if (!Array.isArray(value) || value.length > 200) {
    throw apiError(400, "Provide a recipe with no more than 200 ingredient lines.");
  }
  const lines = value.map((line) => {
    if (!line || typeof line !== "object" || Array.isArray(line)) {
      throw apiError(400, "Each recipe line must include an ingredient and quantity.");
    }
    const ingredientId = Number(line.ingredientId);
    const quantityText = String(line.quantity);
    const quantity = Number(quantityText);
    if (!Number.isInteger(ingredientId) || ingredientId < 1 ||
        !/^\d+(?:\.\d{1,2})?$/.test(quantityText) ||
        !Number.isFinite(quantity) || quantity <= 0 || quantity > 99999999.99) {
      throw apiError(400, "Recipe quantities must be positive numbers with up to two decimal places.");
    }
    return { ingredientId, quantity };
  });
  if (new Set(lines.map((line) => line.ingredientId)).size !== lines.length) {
    throw apiError(400, "Each ingredient can appear only once in a recipe.");
  }
  return lines;
}

app.get("/api/health", async (_req, res) => {
  await pool.query("SELECT 1");
  res.json({ ok: true });
});

app.post("/api/auth/customer/register", authLimiter, async (req, res) => {
  const firstName = requireText(req.body.firstName, "First name", 100);
  const middleName = typeof req.body.middleName === "string" ? req.body.middleName.trim() : "";
  const lastName = requireText(req.body.lastName, "Last name", 100);
  const email = requireText(req.body.email, "Email", 254).toLowerCase();
  const phone = normalizePhone(requireText(req.body.phone, "Phone number", 50));
  const location = requireText(req.body.location, "Location", 255);
  const password = req.body.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw apiError(400, "Enter a valid email address.");
  if (middleName.length > 100) throw apiError(400, "Middle name must be at most 100 characters.");
  if (typeof password !== "string" || password.length < 8 || password.length > 200) {
    throw apiError(400, "Choose a password with at least 8 characters.");
  }
  const [staffAccounts] = await pool.execute(
    "SELECT id FROM staff WHERE email = ? UNION ALL SELECT id FROM admin_account WHERE email = ? LIMIT 1",
    [email, email]
  );
  if (staffAccounts.length) throw apiError(409, "An account with this email already exists.");
  try {
    const [result] = await pool.execute(
      `INSERT INTO customer_accout
         (first_name, middle_name, last_name, email, \`number\`, location, password_hash)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [firstName, middleName || null, lastName, email, phone, location, passwordHash(password)]
    );
    const user = { id: result.insertId, role: "customer", name: [firstName, middleName, lastName].filter(Boolean).join(" "), email };
    setSessionCookie(res, user);
    res.status(201).json({ user });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw apiError(409, "An account with this email or phone number already exists.");
    throw error;
  }
});

app.post("/api/auth/login", authLimiter, async (req, res) => {
  const identifier = requireText(req.body.identifier ?? req.body.email, "Email or phone", 254);
  const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(identifier);
  const email = isEmail ? identifier.toLowerCase() : null;
  const phone = isEmail ? null : normalizePhone(identifier);
  const password = req.body.password;
  if (typeof password !== "string" || password.length > 200) throw apiError(400, "Enter a valid password.");
  const customerLookup = isEmail
    ? "SELECT id, first_name, middle_name, last_name, email, password_hash FROM customer_accout WHERE email = ?"
    : "SELECT id, first_name, middle_name, last_name, email, password_hash FROM customer_accout WHERE `number` = ?";
  const [customers] = await pool.execute(
    customerLookup,
    [isEmail ? email : phone]
  );
  const customer = customers[0];
  if (customer && verifyPassword(password, customer.password_hash)) {
    const user = {
      id: customer.id,
      role: "customer",
      name: [customer.first_name, customer.middle_name, customer.last_name].filter(Boolean).join(" "),
      email: customer.email
    };
    setSessionCookie(res, user);
    res.json({ user });
    return;
  }
  if (!isEmail) throw apiError(401, "The email/phone or password did not match an account.");
  const [administrators] = await pool.execute(
    "SELECT id, email, password_hash FROM admin_account WHERE email = ?",
    [email]
  );
  if (administrators[0]) {
    if (!verifyPassword(password, administrators[0].password_hash)) {
      throw apiError(401, "The email or password did not match an account.");
    }
    const user = { id: administrators[0].id, role: "admin", name: administrators[0].email, email: administrators[0].email };
    setSessionCookie(res, user);
    res.json({ user });
    return;
  }
  const [staff] = await pool.execute(
    "SELECT id, account_role, email, password_hash FROM staff WHERE email = ?",
    [email]
  );
  if (!staff[0] || !verifyPassword(password, staff[0].password_hash)) {
    throw apiError(401, "The email/phone or password did not match an account.");
  }
  const role = staffRole(staff[0].account_role);
  if (!role) throw apiError(403, "This account does not have an application role.");
  const user = { id: staff[0].id, role, name: staff[0].email, email: staff[0].email };
  setSessionCookie(res, user);
  res.json({ user });
});

app.get("/api/auth/session", (req, res) => {
  const { id, role, name, email } = sessionFromRequest(req) || {};
  res.json({ user: id ? { id, role, name, email } : null });
});

app.post("/api/auth/logout", (_req, res) => {
  clearSessionCookie(res);
  res.status(204).end();
});

app.get("/api/setup/admin-status", async (req, res) => {
  if (!isLocalRequest(req)) {
    res.json({ available: false });
    return;
  }
  const [admins] = await pool.execute("SELECT id FROM admin_account LIMIT 1");
  res.json({ available: admins.length === 0 });
});

app.post("/api/setup/administrator", async (req, res) => {
  if (!isLocalRequest(req)) throw apiError(403, "Administrator setup is available only on this computer.");
  const email = requireText(req.body.email, "Email", 254).toLowerCase();
  const password = req.body.password;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      typeof password !== "string" || password.length < 12 || password.length > 200) {
    throw apiError(400, "Provide a valid email and a password with at least 12 characters.");
  }

  const connection = await pool.getConnection();
  let lockAcquired = false;
  try {
    const [locks] = await connection.execute("SELECT GET_LOCK(?, 5) AS acquired", ["pizzahaus-admin-setup"]);
    if (locks[0].acquired !== 1) throw apiError(503, "Administrator setup is busy. Try again.");
    lockAcquired = true;

    const [existingAdmins] = await connection.execute("SELECT id FROM admin_account LIMIT 1");
    if (existingAdmins.length) throw apiError(409, "An administrator is already set up.");
    const [customers] = await connection.execute("SELECT id FROM customer_accout WHERE email = ?", [email]);
    if (customers.length) throw apiError(409, "A customer account already uses this email.");
    const [staff] = await connection.execute("SELECT id FROM staff WHERE email = ?", [email]);
    if (staff.length) throw apiError(409, "A staff account already uses this email.");

    const [result] = await connection.execute(
      "INSERT INTO admin_account (email, password_hash) VALUES (?, ?)",
      [email, passwordHash(password)]
    );
    setSessionCookie(res, { id: result.insertId, role: "admin", name: email, email });
    res.status(201).json({ message: "Administrator account initialized." });
  } finally {
    try {
      if (lockAcquired) {
        await connection.execute("SELECT RELEASE_LOCK(?)", ["pizzahaus-admin-setup"]);
      }
    } finally {
      connection.release();
    }
  }
});

app.post("/api/accounts", requireSession("admin"), async (req, res) => {
  const email = requireText(req.body.email, "Email", 254).toLowerCase();
  const password = req.body.password;
  const role = req.body.role;
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
      !["admin", "manager", "clerk", "staff"].includes(role) ||
      typeof password !== "string" || password.length < 12 || password.length > 200) {
    throw apiError(400, "Provide a valid email, account role, and password with at least 12 characters.");
  }
  const [customerAccount] = await pool.execute("SELECT id FROM customer_accout WHERE email = ?", [email]);
  if (customerAccount.length) throw apiError(409, "A customer account already uses this email.");
  const [existingAccounts] = await pool.execute(
    "SELECT id FROM admin_account WHERE email = ? UNION ALL SELECT id FROM staff WHERE email = ? LIMIT 1",
    [email, email]
  );
  if (existingAccounts.length) throw apiError(409, "An account with this email already exists.");
  try {
    const [result] = role === "admin"
      ? await pool.execute(
        "INSERT INTO admin_account (email, password_hash) VALUES (?, ?)",
        [email, passwordHash(password)]
      )
      : await pool.execute(
        "INSERT INTO staff (account_role, email, password_hash) VALUES (?, ?, ?)",
        [role, email, passwordHash(password)]
      );
    res.status(201).json({ id: result.insertId, role, email });
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY") throw apiError(409, "An account with this email already exists.");
    throw error;
  }
});

app.get("/api/menu-items", async (_req, res) => {
  const [items] = await pool.execute(
    `SELECT mi.MenuItemID, mi.ItemName, mi.Price,
            EXISTS (
              SELECT 1 FROM MenuItemIngredient recipe
              WHERE recipe.MenuItemID = mi.MenuItemID
            ) AS HasRecipe,
            EXISTS (
              SELECT 1 FROM MenuItemIngredient recipe
              WHERE recipe.MenuItemID = mi.MenuItemID
            ) AND NOT EXISTS (
              SELECT 1 FROM MenuItemIngredient recipe
              JOIN Ingredient ingredient ON ingredient.IngredientID = recipe.IngredientID
              WHERE recipe.MenuItemID = mi.MenuItemID
                AND ingredient.CurrentStock < recipe.QtyRequired
            ) AS IsAvailable
       FROM MenuItem mi ORDER BY mi.MenuItemID`
  );
  res.json(items);
});

app.get("/api/menu-customizations", async (_req, res) => {
  const [rows] = await pool.execute(
    "SELECT OptionType, OptionName, PriceDelta FROM MenuCustomizationOption WHERE IsActive = TRUE ORDER BY OptionID"
  );
  res.json(rows);
});

app.get("/api/stores", async (_req, res) => {
  const [stores] = await pool.execute("SELECT StoreID, StoreName, Location, OperatingHours, ManagerName FROM Store ORDER BY StoreID");
  res.json(stores);
});

app.get("/api/customer/favorites", requireSession("customer"), async (req, res) => {
  const [rows] = await pool.execute(
    "SELECT MenuItemID FROM CustomerFavorite WHERE CustomerAccountID = ? ORDER BY CreatedAt, MenuItemID",
    [req.session.id]
  );
  res.json(rows.map((row) => row.MenuItemID));
});

app.put("/api/customer/favorites", requireSession("customer"), async (req, res) => {
  const menuItemIds = req.body.menuItemIds;
  if (!Array.isArray(menuItemIds) || menuItemIds.length > 100 ||
      menuItemIds.some((id) => !Number.isInteger(Number(id)) || Number(id) < 1)) {
    throw apiError(400, "Provide a valid list of favorite menu items.");
  }
  const ids = [...new Set(menuItemIds.map(Number))];
  if (ids.length !== menuItemIds.length) throw apiError(400, "Favorite menu items must be unique.");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    if (ids.length) {
      const placeholders = ids.map(() => "?").join(", ");
      const [matches] = await connection.execute(
        `SELECT MenuItemID FROM MenuItem WHERE MenuItemID IN (${placeholders})`,
        ids
      );
      if (matches.length !== ids.length) throw apiError(400, "A selected favorite menu item no longer exists.");
    }
    await connection.execute("DELETE FROM CustomerFavorite WHERE CustomerAccountID = ?", [req.session.id]);
    for (const id of ids) {
      await connection.execute(
        "INSERT INTO CustomerFavorite (CustomerAccountID, MenuItemID) VALUES (?, ?)",
        [req.session.id, id]
      );
    }
    await connection.commit();
    res.json(ids);
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

app.get("/api/customer/cart-draft", requireSession("customer"), async (req, res) => {
  const [rows] = await pool.execute(
    "SELECT Draft AS draft FROM CustomerCartDraft WHERE CustomerAccountID = ?",
    [req.session.id]
  );
  const draft = typeof rows[0]?.draft === "string" ? JSON.parse(rows[0].draft) : rows[0]?.draft || null;
  res.json({ draft });
});

app.put("/api/customer/cart-draft", requireSession("customer"), async (req, res) => {
  const draft = requireCustomerCartDraft(req.body);
  const [menuItems] = await pool.execute("SELECT MenuItemID, ItemName FROM MenuItem");
  if (draft.items.some((item) => !findMenuItem(menuItems, item.name))) {
    throw apiError(400, "A saved cart contains a menu item that is no longer available.");
  }
  const [options] = await pool.execute(
    "SELECT OptionType, OptionName FROM MenuCustomizationOption WHERE IsActive = TRUE"
  );
  if (draft.items.some((item) =>
    !options.some((option) => option.OptionType === "size" && Number(option.OptionName) === item.size) ||
    !options.some((option) => option.OptionType === "crust" && option.OptionName === item.crust) ||
    item.toppings.some((topping) =>
      !options.some((option) => option.OptionType === "topping" && option.OptionName === topping)
    )
  )) throw apiError(400, "A saved cart contains a customization that is no longer available.");
  const [stores] = await pool.execute("SELECT StoreID FROM Store WHERE StoreID = ?", [draft.storeId]);
  if (!stores.length) throw apiError(400, "The selected store does not exist.");
  await pool.execute(
    `INSERT INTO CustomerCartDraft (CustomerAccountID, Draft)
     VALUES (?, ?)
     ON DUPLICATE KEY UPDATE Draft = VALUES(Draft)`,
    [req.session.id, JSON.stringify(draft)]
  );
  res.json({ saved: true });
});

app.delete("/api/customer/cart-draft", requireSession("customer"), async (req, res) => {
  await pool.execute("DELETE FROM CustomerCartDraft WHERE CustomerAccountID = ?", [req.session.id]);
  res.status(204).end();
});

app.post("/api/orders", requireSession("customer"), async (req, res) => {
  const customerName = requireText(req.body.customerName, "Customer name", 100);
  const contactNumber = requireText(req.body.contactNumber, "Contact number", 50);
  const pickupMethod = req.body.pickupMethod;
  const storeId = Number(req.body.storeId);
  const items = req.body.items;
  const paymentMethod = requireText(req.body.paymentMethod, "Payment method", 50);
  if (!["Pickup", "Delivery"].includes(pickupMethod)) throw apiError(400, "Select pickup or delivery.");
  if (!Number.isInteger(storeId) || storeId < 1) throw apiError(400, "Select a valid store.");
  if (paymentMethod !== "Cash") throw apiError(400, "Orders must be paid in cash at pickup or delivery.");
  if (!Array.isArray(items) || !items.length || items.length > 30) throw apiError(400, "An order must contain between 1 and 30 items.");
  const deliveryLocation = pickupMethod === "Delivery" ? requireText(req.body.deliveryLocation, "Delivery address", 255) : "";
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [customizations] = await connection.execute(
      "SELECT OptionType, OptionName, PriceDelta FROM MenuCustomizationOption WHERE IsActive = TRUE"
    );
    const [stores] = await connection.execute("SELECT StoreID FROM Store WHERE StoreID = ?", [storeId]);
    if (!stores.length) throw apiError(400, "The selected store does not exist.");
    const reference = `PH-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${crypto.randomBytes(5).toString("hex").toUpperCase()}`;
    const paymentStatus = "Pay on pickup/delivery";
    const [orderResult] = await connection.execute(
      `INSERT INTO CustomerOrder
         (CustomerName, ContactNumber, PickupMethod, OrderDateTime, StoreID, CustomerAccountID,
          Reference, DeliveryLocation, Notes, PaymentMethod, PaymentStatus, Status)
       VALUES (?, ?, ?, NOW(), ?, ?, ?, ?, ?, ?, ?, 'Received')`,
      [customerName, contactNumber, pickupMethod, storeId, req.session.id, reference,
        deliveryLocation, String(req.body.notes || "").slice(0, 2000), paymentMethod, paymentStatus]
    );
    for (const item of items) {
      if (!item || typeof item !== "object" || Array.isArray(item)) throw apiError(400, "Each order item must be an object.");
      const itemName = requireText(item.ItemName, "Menu item", 100);
      const quantity = Number(item.Quantity);
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw apiError(400, "Item quantities must be whole numbers between 1 and 99.");
      const [menuItems] = await connection.execute("SELECT MenuItemID, ItemName, Price FROM MenuItem");
      const menu = findMenuItem(menuItems, itemName);
      if (!menu) throw apiError(400, `Menu item "${itemName}" is unavailable.`);
      const [recipeRows] = await connection.execute(
        "SELECT EXISTS (SELECT 1 FROM MenuItemIngredient WHERE MenuItemID = ?) AS HasRecipe",
        [menu.MenuItemID]
      );
      if (!recipeRows[0].HasRecipe) {
        throw apiError(409, `Menu item "${menu.ItemName}" is unavailable until its inventory recipe is configured.`);
      }
      const size = Number(item.Size || 10);
      const crust = String(item.Crust || "Classic");
      const toppings = item.Toppings === undefined ? [] : item.Toppings;
      const sizeOption = customizations.find((option) =>
        option.OptionType === "size" && Number(option.OptionName) === size
      );
      const crustOption = customizations.find((option) =>
        option.OptionType === "crust" && option.OptionName === crust
      );
      if (!sizeOption) throw apiError(400, "The selected pizza size is unavailable.");
      if (!crustOption) throw apiError(400, "The selected crust is unavailable.");
      if (!Array.isArray(toppings) || toppings.length > 3 ||
          toppings.some((topping) => !customizations.some((option) =>
            option.OptionType === "topping" && option.OptionName === topping
          )) ||
          new Set(toppings).size !== toppings.length) {
        throw apiError(400, "The selected extra toppings are invalid.");
      }
      const price = Number(menu.Price) + Number(sizeOption.PriceDelta) + Number(crustOption.PriceDelta)
        + toppings.reduce((total, topping) => total + Number(customizations.find((option) =>
          option.OptionType === "topping" && option.OptionName === topping
        ).PriceDelta), 0);
      await connection.execute(
        `INSERT INTO OrderDetails (OrderID, MenuItemID, Quantity, Price, SizeInches, Crust, Toppings)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [orderResult.insertId, menu.MenuItemID, quantity, price, size, crust, JSON.stringify(toppings)]
      );
      await connection.execute(
        `INSERT INTO InventoryTransaction (IngredientID, DeliveryID, OrderID, TransactionType, Quantity, TransactionDate)
         SELECT IngredientID, NULL, ?, 'Stock-Out', QtyRequired * ?, NOW()
           FROM MenuItemIngredient WHERE MenuItemID = ?`,
        [orderResult.insertId, quantity, menu.MenuItemID]
      );
    }
    await connection.execute("DELETE FROM CustomerCartDraft WHERE CustomerAccountID = ?", [req.session.id]);
    await connection.commit();
    const savedOrders = await getOrders(pool, req.session.id);
    res.status(201).json(savedOrders.find((order) => order.OrderID === orderResult.insertId));
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

app.get("/api/orders/mine", requireSession("customer"), async (req, res) => {
  res.json(await getOrders(pool, req.session.id));
});

app.get("/api/orders", requireSession("admin", "clerk"), async (_req, res) => {
  res.json(await getOrders(pool));
});

app.patch("/api/orders/:id/status", requireSession("admin", "clerk"), async (req, res) => {
  const statuses = ["Received", "Preparing", "Ready", "Completed", "Delivered", "Cancelled"];
  if (!statuses.includes(req.body.status)) throw apiError(400, "Select a valid order status.");
  const orderId = Number(req.params.id);
  const [result] = await pool.execute("UPDATE CustomerOrder SET Status = ? WHERE OrderID = ?", [req.body.status, orderId]);
  if (!result.affectedRows) {
    const [existing] = await pool.execute("SELECT OrderID FROM CustomerOrder WHERE OrderID = ?", [orderId]);
    if (!existing.length) throw apiError(404, "The order was not found.");
  }
  const orders = await getOrders(pool);
  res.json(orders.find((order) => order.OrderID === orderId));
});

app.get("/api/staff/requests", requireSession("admin", "clerk"), async (_req, res) => {
  const [requests] = await pool.query(
    `SELECT FeedbackID, CustomerName, Email, Rating, Branch, Topic, OrderReference,
            Message, Status, StaffResponse, SubmittedAt
       FROM CustomerFeedback
      ORDER BY SubmittedAt DESC, FeedbackID DESC`
  );
  res.json(requests);
});

app.patch("/api/staff/requests/:id", requireSession("admin", "clerk"), async (req, res) => {
  const requestId = Number(req.params.id);
  const statuses = ["Pending", "In progress", "Resolved"];
  const response = req.body.response;
  if (!Number.isInteger(requestId) || requestId < 1 ||
      !statuses.includes(req.body.status) ||
      typeof response !== "string" || response.length > 2000) {
    throw apiError(400, "Provide a valid request status and a response under 2000 characters.");
  }
  const [result] = await pool.execute(
    "UPDATE CustomerFeedback SET Status = ?, StaffResponse = ? WHERE FeedbackID = ?",
    [req.body.status, response.trim() || null, requestId]
  );
  if (!result.affectedRows) {
    const [existing] = await pool.execute(
      "SELECT FeedbackID FROM CustomerFeedback WHERE FeedbackID = ?",
      [requestId]
    );
    if (!existing.length) throw apiError(404, "The customer request was not found.");
  }
  const [requests] = await pool.execute(
    `SELECT FeedbackID, CustomerName, Email, Rating, Branch, Topic, OrderReference,
            Message, Status, StaffResponse, SubmittedAt
       FROM CustomerFeedback WHERE FeedbackID = ?`,
    [requestId]
  );
  res.json(requests[0]);
});

app.get("/api/admin/data", requireSession("admin"), async (_req, res) => {
  const data = {};
  for (const [table, config] of Object.entries(tableConfig)) {
    if (table === "InventoryTransaction") {
      const [transactions] = await pool.query("SELECT * FROM InventoryTransaction ORDER BY TransactionID");
      data[table] = transactions;
      continue;
    }
    const [rows] = await pool.query(`SELECT * FROM \`${table}\` ORDER BY \`${config.id}\``);
    data[table] = rows;
  }
  data.CustomerOrder = await getOrders(pool);
  data.OrderDetails = data.CustomerOrder.flatMap((order) => order.OrderItems);
  const [recipeLines] = await pool.query(
    "SELECT MenuItemID, IngredientID, QtyRequired FROM MenuItemIngredient ORDER BY MenuItemID, IngredientID"
  );
  data.MenuItemIngredient = recipeLines;
  res.json(data);
});

app.put("/api/admin/menu-recipes/:menuItemId", requireSession("admin"), async (req, res) => {
  const menuItemId = Number(req.params.menuItemId);
  if (!Number.isInteger(menuItemId) || menuItemId < 1) throw apiError(400, "Select a valid menu item.");
  const recipeLines = requireMenuRecipeLines(req.body && req.body.ingredients);
  if (!recipeLines.length) throw apiError(400, "Add at least one ingredient to save a menu recipe.");
  const connection = await pool.getConnection();
  let transactionStarted = false;
  try {
    await connection.beginTransaction();
    transactionStarted = true;
    const [menuItems] = await connection.execute(
      "SELECT MenuItemID FROM MenuItem WHERE MenuItemID = ? FOR UPDATE",
      [menuItemId]
    );
    if (!menuItems.length) throw apiError(404, "The menu item was not found.");
    if (recipeLines.length) {
      const placeholders = recipeLines.map(() => "?").join(", ");
      const [ingredients] = await connection.execute(
        `SELECT IngredientID FROM Ingredient WHERE IngredientID IN (${placeholders})`,
        recipeLines.map((line) => line.ingredientId)
      );
      if (ingredients.length !== recipeLines.length) {
        throw apiError(400, "A selected ingredient does not exist.");
      }
    }
    await connection.execute("DELETE FROM MenuItemIngredient WHERE MenuItemID = ?", [menuItemId]);
    for (const line of recipeLines) {
      await connection.execute(
        "INSERT INTO MenuItemIngredient (MenuItemID, IngredientID, QtyRequired) VALUES (?, ?, ?)",
        [menuItemId, line.ingredientId, line.quantity]
      );
    }
    await connection.commit();
    transactionStarted = false;
    res.json({ MenuItemID: menuItemId, ingredients: recipeLines.length });
  } catch (error) {
    if (transactionStarted) await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
});

app.post("/api/admin/:table", requireSession("admin"), async (req, res) => {
  const { table } = req.params;
  const config = tableConfig[table];
  if (!config) throw apiError(404, "This data table cannot be edited.");
  validateMenuCustomization(table, req.body, true);
  const fields = config.columns.filter((column) => req.body[column] !== undefined);
  if (!fields.length) throw apiError(400, "Provide at least one valid field.");
  const nullableFields = new Set(["StaffID", "DeliveryID", "OrderID"]);
  const values = fields.map((field) =>
    req.body[field] === "" && nullableFields.has(field) ? null : req.body[field]
  );
  try {
    const [result] = await pool.execute(
      `INSERT INTO \`${table}\` (${fields.map((field) => `\`${field}\``).join(", ")})
       VALUES (${fields.map(() => "?").join(", ")})`,
      values
    );
    const [rows] = await pool.execute(`SELECT * FROM \`${table}\` WHERE \`${config.id}\` = ?`, [result.insertId]);
    res.status(201).json(rows[0]);
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY" && table === "MenuCustomizationOption") {
      throw apiError(409, "That customization type and name already exist.");
    }
    throw error;
  }
});

app.put("/api/admin/:table/:id", requireSession("admin"), async (req, res) => {
  const { table } = req.params;
  if (table === "InventoryTransaction") throw apiError(409, "Inventory transactions are append-only.");
  const config = tableConfig[table];
  if (!config) throw apiError(404, "This data table cannot be edited.");
  validateMenuCustomization(table, req.body, false);
  const fields = config.columns.filter((column) => req.body[column] !== undefined);
  if (!fields.length) throw apiError(400, "Provide at least one valid field.");
  const nullableFields = new Set(["StaffID", "DeliveryID", "OrderID"]);
  let result;
  try {
    [result] = await pool.execute(
      `UPDATE \`${table}\` SET ${fields.map((field) => `\`${field}\` = ?`).join(", ")} WHERE \`${config.id}\` = ?`,
      [...fields.map((field) => req.body[field] === "" && nullableFields.has(field) ? null : req.body[field]), req.params.id]
    );
  } catch (error) {
    if (error.code === "ER_DUP_ENTRY" && table === "MenuCustomizationOption") {
      throw apiError(409, "That customization type and name already exist.");
    }
    throw error;
  }
  if (!result.affectedRows) {
    const [existing] = await pool.execute(`SELECT \`${config.id}\` FROM \`${table}\` WHERE \`${config.id}\` = ?`, [req.params.id]);
    if (!existing.length) throw apiError(404, "The record was not found.");
  }
  const [rows] = await pool.execute(`SELECT * FROM \`${table}\` WHERE \`${config.id}\` = ?`, [req.params.id]);
  res.json(rows[0]);
});

app.delete("/api/admin/:table/:id", requireSession("admin"), async (req, res) => {
  const { table } = req.params;
  const config = tableConfig[table];
  if (!config || table === "InventoryTransaction") throw apiError(404, "This data table cannot be deleted.");
  const [result] = await pool.execute(`DELETE FROM \`${table}\` WHERE \`${config.id}\` = ?`, [req.params.id]);
  if (!result.affectedRows) throw apiError(404, "The record was not found.");
  res.status(204).end();
});

app.post("/api/feedback", async (req, res) => {
  const name = requireText(req.body.name, "Name", 100);
  const email = requireText(req.body.email, "Email", 254).toLowerCase();
  const rating = Number(req.body.rating);
  const branch = requireText(req.body.branch, "Branch", 100);
  const topic = requireText(req.body.topic, "Topic", 50);
  const message = requireText(req.body.message, "Message", 5000);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw apiError(400, "Enter a valid email and a rating from 1 to 5.");
  }
  if (branch !== "Not sure / general question") {
    const [stores] = await pool.execute("SELECT StoreID FROM Store WHERE StoreName = ?", [branch]);
    if (!stores.length) throw apiError(400, "Select a current PizzaHaus branch.");
  }
  const [result] = await pool.execute(
    `INSERT INTO CustomerFeedback (CustomerName, Email, Rating, Branch, Topic, OrderReference, Message, IsPublic)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [name, email, rating, branch, topic, String(req.body.orderReference || "").slice(0, 32) || null, message,
      Boolean(req.body.isPublic)]
  );
  res.status(201).json({ id: result.insertId });
});

app.get("/api/feedback/summary", async (_req, res) => {
  const [[summary]] = await pool.execute("SELECT COUNT(*) AS total, AVG(Rating) AS average FROM CustomerFeedback");
  const [rows] = await pool.execute("SELECT Rating AS rating, COUNT(*) AS count FROM CustomerFeedback GROUP BY Rating");
  const counts = Object.fromEntries([1, 2, 3, 4, 5].map((rating) => [rating, 0]));
  rows.forEach((row) => { counts[row.rating] = row.count; });
  res.json({ total: Number(summary.total), average: Number(summary.average || 0), counts });
});

app.get("/api/feedback/public", async (_req, res) => {
  const [rows] = await pool.execute(
    `SELECT CustomerName AS name, Rating AS rating, Branch AS branch, Message AS message, SubmittedAt AS submittedAt
       FROM CustomerFeedback WHERE IsPublic = TRUE ORDER BY SubmittedAt DESC LIMIT 20`
  );
  res.json(rows);
});

app.use(express.static(path.resolve(root, "midterm"), { extensions: ["html"], index: "index.html" }));
app.use("/api", (_req, _res, next) => next(apiError(404, "API route not found.")));
app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(Number.isInteger(error.status) ? error.status : 500)
    .json({ error: error.status ? error.message : "The request could not be completed." });
});

const server = app.listen(port, () => console.log(`PizzaHaus API listening on http://localhost:${port}`));
async function shutdown() {
  server.close();
  await pool.end();
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
