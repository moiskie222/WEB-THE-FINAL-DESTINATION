# PizzaHaus

The `midterm` website is served by the Node API in `api`. Customer accounts, saved carts and favorites, orders and their customizations, separate admin and staff accounts, menu/customization prices, order-status changes, and customer requests are stored in MySQL.

## Requirements

- Node.js 18 or newer
- MySQL Server 8.0.16 or newer

## Database setup

1. For a new database, run `pizzahaus_database.sql` in MySQL Workbench. It creates separate `admin_account` and `staff` tables. **It drops and recreates `PizzaHouseDB`; only run it when you intend to reset the database and lose its current data.**
2. Then run `accounts_orders_feedback.sql`, `customer_state_and_order_customization.sql`, and `customer_phone_login.sql`, in that order, once each. These add customer authentication, order checkout and customization fields, staff-managed customer request status and responses, saved carts, favorites, database-managed customization prices, and unique phone-number sign-in. In particular, `customer_state_and_order_customization.sql` creates the `CustomerFavorite` table required to save favorites.
3. Create a private MySQL user for the API, or use an existing database user with select/insert/update/delete access:

   ```sql
   CREATE USER 'pizzahaus_api'@'localhost' IDENTIFIED BY 'use-a-private-password';
   GRANT SELECT, INSERT, UPDATE, DELETE ON PizzaHouseDB.* TO 'pizzahaus_api'@'localhost';
   FLUSH PRIVILEGES;
   ```

If `PizzaHouseDB` already has data you want to keep, back it up and do not rerun the seed script. This schema change is intended for a fresh database reset; the API expects the separate account tables and the `StaffID` audit fields. For an existing installation with `accounts_orders_feedback.sql` and `customer_state_and_order_customization.sql` already applied, run only `customer_phone_login.sql`. It normalizes saved phone numbers and enforces uniqueness; resolve any customers sharing a phone number before adding that unique index.

## Configure and run

1. Open `api/.env` and set `MYSQL_HOST`, `MYSQL_PORT`, `MYSQL_USER`, `MYSQL_PASSWORD`, and `MYSQL_DATABASE` for your MySQL server.
2. Set `SESSION_SECRET` to a private random value of at least 32 characters. `ADMIN_SETUP_TOKEN` is not used.
3. Make sure MySQL Server is running. Then open a terminal in the project root and run:

   ```text
   npm install
   ```

4. Start the app:

   ```text
   npm start
   ```

5. Open `http://localhost:3000/staff-login.html` on the same computer. If no administrator exists, the page shows a first-time setup form with `admin@pizzahouse.local` prefilled. Choose a password of at least 12 characters; setup signs you in automatically. This setup is restricted to local connections.

   To reset an existing admin password from a terminal instead, run `npm run setup:admin`. Enter that admin's email and a new password at the prompts; password input is hidden. The password is stored as a scrypt hash.

The administrator can manage menu and inventory records and create additional administrator or staff accounts; staff can manage orders and customer requests. The API serves the `midterm` website and database routes together. Do not open HTML files directly or use Live Server alone.

Passwords are stored as scrypt hashes. Customer sign-up requires an email, phone number, and location, then signs the customer in; customers can later sign in with either their email or phone number. Cart saving and checkout require an authenticated account. Prices, available stock, branches, customization options, customer favorites, cart drafts, submitted orders, and feedback come from MySQL. Checkout currently accepts cash at pickup or delivery; no online payment provider is configured.

The seed SQL defines inventory recipes only for menu items 101–103. Other items without recipes remain unavailable at checkout. Recipes can be managed directly in the `MenuItemIngredient` table; enter actual ingredient quantities per menu item because the application does not guess recipes. Orders recheck inventory in MySQL at checkout.
