DROP DATABASE IF EXISTS PizzaHouseDB;
CREATE DATABASE PizzaHouseDB
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;
USE PizzaHouseDB;

CREATE TABLE admin_account (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_admin_account_email (email)
) ENGINE=InnoDB;

CREATE TABLE staff (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  account_role VARCHAR(50) NOT NULL,
  email VARCHAR(254) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_staff_email (email),
  CONSTRAINT chk_staff_role CHECK (account_role IN ('manager', 'clerk', 'staff'))
) ENGINE=InnoDB;

CREATE TABLE customer_accout (
  id INT UNSIGNED NOT NULL AUTO_INCREMENT,
  first_name VARCHAR(100) NOT NULL,
  last_name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL,
  `number` VARCHAR(50) NOT NULL,
  location VARCHAR(255) NOT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_customer_accout_email (email)
) ENGINE=InnoDB;

CREATE TABLE Store (
  StoreID INT AUTO_INCREMENT PRIMARY KEY,
  StoreName VARCHAR(100) NOT NULL,
  Location VARCHAR(255) NOT NULL,
  OperatingHours VARCHAR(100) NOT NULL,
  ManagerName VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE Ingredient (
  IngredientID INT AUTO_INCREMENT PRIMARY KEY,
  IngredientName VARCHAR(100) NOT NULL,
  UnitMeasure VARCHAR(50) NOT NULL,
  CurrentStock DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  ReorderLevel DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  CONSTRAINT chk_ingredient_stock CHECK (CurrentStock >= 0),
  CONSTRAINT chk_ingredient_reorder CHECK (ReorderLevel >= 0)
) ENGINE=InnoDB;

CREATE TABLE Supplier (
  SupplierID INT AUTO_INCREMENT PRIMARY KEY,
  SupplierName VARCHAR(100) NOT NULL,
  ContactInfo VARCHAR(50) NOT NULL,
  Address VARCHAR(255) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE MenuItem (
  MenuItemID INT AUTO_INCREMENT PRIMARY KEY,
  ItemName VARCHAR(100) NOT NULL,
  Price DECIMAL(10,2) NOT NULL,
  CONSTRAINT chk_menuitem_price CHECK (Price >= 0)
) ENGINE=InnoDB;

CREATE TABLE CustomerOrder (
  OrderID INT AUTO_INCREMENT PRIMARY KEY,
  CustomerName VARCHAR(100) NOT NULL,
  ContactNumber VARCHAR(50) NOT NULL,
  PickupMethod VARCHAR(50) NOT NULL,
  OrderDateTime DATETIME NOT NULL,
  StoreID INT NOT NULL,
  StaffID INT UNSIGNED NULL,
  CustomerAccountID INT UNSIGNED NULL,
  FOREIGN KEY (StoreID) REFERENCES Store(StoreID),
  FOREIGN KEY (StaffID) REFERENCES staff(id) ON DELETE SET NULL,
  FOREIGN KEY (CustomerAccountID) REFERENCES customer_accout(id)
    ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE OrderDetails (
  OrderDetailID INT AUTO_INCREMENT PRIMARY KEY,
  OrderID INT NOT NULL,
  MenuItemID INT NOT NULL,
  Quantity INT NOT NULL,
  Price DECIMAL(10,2) NOT NULL,
  CONSTRAINT chk_orderdetails_qty CHECK (Quantity > 0),
  CONSTRAINT chk_orderdetails_price CHECK (Price >= 0),
  FOREIGN KEY (OrderID) REFERENCES CustomerOrder(OrderID),
  FOREIGN KEY (MenuItemID) REFERENCES MenuItem(MenuItemID)
) ENGINE=InnoDB;

CREATE TABLE Delivery (
  DeliveryID INT AUTO_INCREMENT PRIMARY KEY,
  SupplierID INT NOT NULL,
  StoreID INT NOT NULL,
  StaffID INT UNSIGNED NULL,
  DeliveryDate DATE NOT NULL,
  TotalQuantity DECIMAL(10,2) NOT NULL,
  CONSTRAINT chk_delivery_qty CHECK (TotalQuantity > 0),
  FOREIGN KEY (SupplierID) REFERENCES Supplier(SupplierID),
  FOREIGN KEY (StoreID) REFERENCES Store(StoreID),
  FOREIGN KEY (StaffID) REFERENCES staff(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE InventoryTransaction (
  TransactionID INT AUTO_INCREMENT PRIMARY KEY,
  IngredientID INT NOT NULL,
  DeliveryID INT NULL,
  OrderID INT NULL,
  TransactionType VARCHAR(50) NOT NULL,
  Quantity DECIMAL(10,2) NOT NULL,
  TransactionDate DATETIME NOT NULL,
  FOREIGN KEY (IngredientID) REFERENCES Ingredient(IngredientID),
  FOREIGN KEY (DeliveryID) REFERENCES Delivery(DeliveryID),
  FOREIGN KEY (OrderID) REFERENCES CustomerOrder(OrderID)
) ENGINE=InnoDB;

CREATE TABLE DailyReport (
  ReportID INT AUTO_INCREMENT PRIMARY KEY,
  StoreID INT NOT NULL,
  StaffID INT UNSIGNED NULL,
  ReportDate DATE NOT NULL,
  TotalSales DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  TotalOrders INT NOT NULL DEFAULT 0,
  UNIQUE KEY uq_store_report_date (StoreID, ReportDate),
  FOREIGN KEY (StoreID) REFERENCES Store(StoreID),
  FOREIGN KEY (StaffID) REFERENCES staff(id) ON DELETE SET NULL
) ENGINE=InnoDB;

CREATE TABLE QualityIssue (
  IssueID INT AUTO_INCREMENT PRIMARY KEY,
  OrderID INT NOT NULL,
  Description TEXT NOT NULL,
  DateReported DATETIME NOT NULL,
  ResolutionStatus VARCHAR(50) NOT NULL,
  FOREIGN KEY (OrderID) REFERENCES CustomerOrder(OrderID)
) ENGINE=InnoDB;

CREATE TABLE MenuItemIngredient (
  MenuItemID INT NOT NULL,
  IngredientID INT NOT NULL,
  QtyRequired DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (MenuItemID, IngredientID),
  CONSTRAINT chk_recipe_qty CHECK (QtyRequired > 0),
  FOREIGN KEY (MenuItemID) REFERENCES MenuItem(MenuItemID),
  FOREIGN KEY (IngredientID) REFERENCES Ingredient(IngredientID)
) ENGINE=InnoDB;

CREATE TABLE DailyReportIngredientUsage (
  ReportID INT NOT NULL,
  IngredientID INT NOT NULL,
  QtyUsed DECIMAL(10,2) NOT NULL,
  PRIMARY KEY (ReportID, IngredientID),
  FOREIGN KEY (ReportID) REFERENCES DailyReport(ReportID),
  FOREIGN KEY (IngredientID) REFERENCES Ingredient(IngredientID)
) ENGINE=InnoDB;

INSERT INTO customer_accout (first_name, last_name, email, `number`, location) VALUES
  ('Ana', 'Cruz', 'ana.cruz@email.com', '0917-111-1111', 'Centro, Sipocot, Camarines Sur'),
  ('Ben', 'Lopez', 'ben.lopez@email.com', '0918-222-2222', 'Tara, Sipocot, Camarines Sur');

INSERT INTO Store (StoreName, Location, OperatingHours, ManagerName) VALUES
  ('Pizza House - Centro Branch', 'Centro, Sipocot, Camarines Sur', '10:00 AM - 9:00 PM', 'Mr. Christian'),
  ('Pizza House - Tara Branch', 'Tara, Sipocot, Camarines Sur', '10:00 AM - 9:00 PM', 'Branch Manager');

INSERT INTO Supplier (SupplierName, ContactInfo, Address) VALUES
  ('Pizza House Naga Supply Warehouse', '0938-326-0326', 'Naga City, Camarines Sur');

INSERT INTO Ingredient (IngredientName, UnitMeasure, CurrentStock, ReorderLevel) VALUES
  ('Mozzarella Cheese', 'grams', 5000.00, 1000.00),
  ('Pizza Dough', 'pieces', 100.00, 20.00),
  ('Pizza Sauce', 'grams', 4000.00, 800.00),
  ('Pineapple Chunks', 'grams', 2500.00, 500.00),
  ('Ham', 'grams', 3000.00, 600.00),
  ('Pepperoni', 'grams', 2500.00, 500.00),
  ('Mushrooms', 'grams', 2000.00, 400.00),
  ('Garlic', 'grams', 1500.00, 300.00),
  ('Chinese Sausage', 'grams', 2000.00, 400.00),
  ('Tuna', 'grams', 2500.00, 500.00),
  ('Corn Kernels', 'grams', 2000.00, 400.00),
  ('Bacon', 'grams', 2500.00, 500.00),
  ('Beef', 'grams', 3000.00, 600.00),
  ('Crab Meat', 'grams', 2000.00, 400.00),
  ('Coca-Cola', 'liters', 100.00, 20.00),
  ('Cheddar Cheese', 'grams', 3000.00, 600.00),
  ('Onions', 'grams', 2000.00, 400.00),
  ('Bell Peppers', 'grams', 2000.00, 400.00),
  ('Olives', 'grams', 1500.00, 300.00),
  ('Jalapenos', 'grams', 1500.00, 300.00),
  ('Tomatoes', 'grams', 2000.00, 400.00),
  ('Spinach', 'grams', 1500.00, 300.00),
  ('Feta Cheese', 'grams', 2000.00, 400.00),
  ('Basil', 'grams', 1000.00, 200.00),
  ('Oregano', 'grams', 1000.00, 200.00),
  ('Red Pepper Flakes', 'grams', 1000.00, 200.00),
  ('Chicken', 'grams', 3000.00, 600.00),
  ('Salami', 'grams', 2500.00, 500.00),
  ('Artichokes', 'grams', 1500.00, 300.00),
  ('Capers', 'grams', 1000.00, 200.00),
  ('Anchovies', 'grams', 1000.00, 200.00);

INSERT INTO MenuItem (MenuItemID, ItemName, Price) VALUES
  (101, 'Pepperoni', 150.00),
  (102, 'Hawaiian', 150.00),
  (103, 'Ham and Cheese', 150.00),
  (104, 'Porkfloss', 180.00),
  (105, 'Overload', 190.00),
  (106, 'Pizzahaus Special', 220.00),
  (107, 'Beef & Mushroom', 180.00),
  (108, 'Crab & Garlic', 180.00),
  (109, 'Chinese Sausage', 180.00),
  (110, 'Tuna & Corn', 180.00),
  (111, 'Cheeseburger', 180.00),
  (112, 'Regular Ham & Cheese & 1.5 Coke', 225.00),
  (113, 'Regular Ham & Cheese and Hawaiian & 1.5 Coke', 375.00),
  (114, 'Bacon & Hawaiian', 170.00),
  (115, 'Overload & Ham and Cheese', 170.00);

INSERT INTO MenuItemIngredient (MenuItemID, IngredientID, QtyRequired) VALUES
  (101, 1, 100.00), (101, 2, 1.00), (101, 3, 80.00), (101, 6, 70.00),
  (102, 1, 100.00), (102, 2, 1.00), (102, 3, 80.00), (102, 4, 60.00), (102, 5, 60.00),
  (103, 1, 100.00), (103, 2, 1.00), (103, 3, 80.00), (103, 5, 70.00),
  (104, 1, 100.00), (104, 2, 1.00), (104, 3, 80.00), (104, 5, 70.00),
  (105, 1, 120.00), (105, 2, 1.00), (105, 3, 100.00), (105, 4, 80.00), (105, 5, 80.00),
  (106, 1, 150.00), (106, 2, 1.00), (106, 3, 120.00), (106, 4, 90.00), (106, 5, 90.00),
  (107, 1, 120.00), (107, 2, 1.00), (107, 3, 100.00), (107, 5, 80.00),
  (108, 1, 120.00), (108, 2, 1.00), (108, 3, 100.00), (108, 5, 80.00),
  (109, 1, 120.00), (109, 2, 1.00), (109, 3, 100.00), (109, 5, 80.00),
  (110, 1, 120.00), (110, 2, 1.00), (110, 3, 100.00), (110, 5, 80.00),
  (111, 1, 120.00), (111, 2, 1.00), (111, 3, 100.00), (111, 5, 80.00),
  (112, 1, 100.00), (112, 2, 1.00), (112, 3, 80.00), (112, 5, 70.00),
  (113, 1, 100.00), (113, 2, 1.00), (113, 3, 80.00), (113, 4, 60.00), (113, 5, 60.00),
  (114, 1, 120.00), (114, 2, 1.00), (114, 3, 100.00), (114, 4, 80.00), (114, 5, 80.00),
  (115, 1, 120.00), (115, 2, 1.00), (115, 3, 100.00), (115, 4, 80.00), (115, 5, 80.00);

DELIMITER //

CREATE FUNCTION fn_GetOrderSubtotal(p_OrderID INT)
RETURNS DECIMAL(10,2)
DETERMINISTIC
READS SQL DATA
BEGIN
  DECLARE v_Subtotal DECIMAL(10,2);

  SELECT IFNULL(SUM(Quantity * Price), 0.00)
  INTO v_Subtotal
  FROM OrderDetails
  WHERE OrderID = p_OrderID;

  RETURN v_Subtotal;
END //

CREATE FUNCTION fn_GetIngredientNeeded(
  p_MenuItemID INT,
  p_IngredientID INT,
  p_Quantity INT
)
RETURNS DECIMAL(10,2)
DETERMINISTIC
READS SQL DATA
BEGIN
  DECLARE v_NeededQty DECIMAL(10,2);

  SELECT IFNULL(QtyRequired * p_Quantity, 0.00)
  INTO v_NeededQty
  FROM MenuItemIngredient
  WHERE MenuItemID = p_MenuItemID
    AND IngredientID = p_IngredientID;

  RETURN v_NeededQty;
END //

CREATE FUNCTION fn_HasSufficientStock(
  p_MenuItemID INT,
  p_IngredientID INT,
  p_Quantity INT
)
RETURNS TINYINT(1)
DETERMINISTIC
READS SQL DATA
BEGIN
  DECLARE v_Required DECIMAL(10,2);
  DECLARE v_CurrentStock DECIMAL(10,2);

  SELECT IFNULL(QtyRequired * p_Quantity, 0.00)
  INTO v_Required
  FROM MenuItemIngredient
  WHERE MenuItemID = p_MenuItemID
    AND IngredientID = p_IngredientID;

  SELECT IFNULL(CurrentStock, 0.00)
  INTO v_CurrentStock
  FROM Ingredient
  WHERE IngredientID = p_IngredientID;

  IF v_CurrentStock >= v_Required THEN
    RETURN 1;
  ELSE
    RETURN 0;
  END IF;
END //

CREATE FUNCTION fn_GetDailyBranchSales(
  p_StoreID INT,
  p_ReportDate DATE
)
RETURNS DECIMAL(10,2)
DETERMINISTIC
READS SQL DATA
BEGIN
  DECLARE v_DailySales DECIMAL(10,2);

  SELECT IFNULL(SUM(od.Quantity * od.Price), 0.00)
  INTO v_DailySales
  FROM CustomerOrder co
  JOIN OrderDetails od ON co.OrderID = od.OrderID
  WHERE co.StoreID = p_StoreID
    AND DATE(co.OrderDateTime) = p_ReportDate;

  RETURN v_DailySales;
END //

CREATE TRIGGER trg_BeforeStockOut_CheckStock
BEFORE INSERT ON InventoryTransaction
FOR EACH ROW
BEGIN
  DECLARE v_AvailableStock DECIMAL(10,2);

  IF NEW.TransactionType = 'Stock-Out' THEN
    SELECT CurrentStock INTO v_AvailableStock
    FROM Ingredient
    WHERE IngredientID = NEW.IngredientID;

    IF v_AvailableStock < NEW.Quantity THEN
      SIGNAL SQLSTATE '45000'
      SET MESSAGE_TEXT = 'Transaction blocked: Insufficient ingredient stock available.';
    END IF;
  END IF;
END //

CREATE TRIGGER trg_AfterInventoryTransaction_UpdateStock
AFTER INSERT ON InventoryTransaction
FOR EACH ROW
BEGIN
  IF NEW.TransactionType = 'Stock-In' THEN
    UPDATE Ingredient
    SET CurrentStock = CurrentStock + NEW.Quantity
    WHERE IngredientID = NEW.IngredientID;
  ELSEIF NEW.TransactionType = 'Stock-Out' THEN
    UPDATE Ingredient
    SET CurrentStock = CurrentStock - NEW.Quantity
    WHERE IngredientID = NEW.IngredientID;
  ELSEIF NEW.TransactionType = 'Adjustment' THEN
    UPDATE Ingredient
    SET CurrentStock = NEW.Quantity
    WHERE IngredientID = NEW.IngredientID;
  END IF;
END //

CREATE TRIGGER trg_BeforeOrderDetailInsert_ValidatePrice
BEFORE INSERT ON OrderDetails
FOR EACH ROW
BEGIN
  DECLARE v_CatalogPrice DECIMAL(10,2);

  IF NEW.Quantity <= 0 THEN
    SIGNAL SQLSTATE '45000'
    SET MESSAGE_TEXT = 'Order error: Item quantity must be at least 1.';
  END IF;

  SELECT Price INTO v_CatalogPrice
  FROM MenuItem
  WHERE MenuItemID = NEW.MenuItemID;

  IF NEW.Price IS NULL OR NEW.Price <= 0 THEN
    SET NEW.Price = v_CatalogPrice;
  END IF;
END //

CREATE PROCEDURE sp_ProcessCustomerOrder(
  IN p_CustomerName VARCHAR(100),
  IN p_ContactNumber VARCHAR(50),
  IN p_PickupMethod VARCHAR(50),
  IN p_StoreID INT,
  IN p_StaffID INT UNSIGNED,
  IN p_CustomerAccountID INT UNSIGNED,
  IN p_MenuItemID INT,
  IN p_Quantity INT,
  OUT p_OrderID INT
)
BEGIN
  DECLARE v_Price DECIMAL(10,2);

  SELECT Price INTO v_Price
  FROM MenuItem
  WHERE MenuItemID = p_MenuItemID;

  INSERT INTO CustomerOrder (
    CustomerName, ContactNumber, PickupMethod, OrderDateTime, StoreID, StaffID, CustomerAccountID
  )
  VALUES (
    p_CustomerName, p_ContactNumber, p_PickupMethod, NOW(), p_StoreID, p_StaffID, p_CustomerAccountID
  );

  SET p_OrderID = LAST_INSERT_ID();

  INSERT INTO OrderDetails (OrderID, MenuItemID, Quantity, Price)
  VALUES (p_OrderID, p_MenuItemID, p_Quantity, v_Price);

  INSERT INTO InventoryTransaction (IngredientID, DeliveryID, OrderID, TransactionType, Quantity, TransactionDate)
  SELECT
    mi.IngredientID,
    NULL,
    p_OrderID,
    'Stock-Out',
    (mi.QtyRequired * p_Quantity),
    NOW()
  FROM MenuItemIngredient mi
  WHERE mi.MenuItemID = p_MenuItemID;
END //

CREATE PROCEDURE sp_ReceiveDelivery(
  IN p_SupplierID INT,
  IN p_StoreID INT,
  IN p_StaffID INT UNSIGNED,
  IN p_IngredientID INT,
  IN p_Quantity DECIMAL(10,2)
)
BEGIN
  DECLARE v_DeliveryID INT;

  INSERT INTO Delivery (SupplierID, StoreID, StaffID, DeliveryDate, TotalQuantity)
  VALUES (p_SupplierID, p_StoreID, p_StaffID, CURDATE(), p_Quantity);

  SET v_DeliveryID = LAST_INSERT_ID();

  INSERT INTO InventoryTransaction (IngredientID, DeliveryID, OrderID, TransactionType, Quantity, TransactionDate)
  VALUES (p_IngredientID, v_DeliveryID, NULL, 'Stock-In', p_Quantity, NOW());
END //

CREATE PROCEDURE sp_GenerateDailyReport(
  IN p_StoreID INT,
  IN p_StaffID INT UNSIGNED,
  IN p_ReportDate DATE
)
BEGIN
  DECLARE v_TotalSales DECIMAL(10,2);
  DECLARE v_TotalOrders INT;
  DECLARE v_ReportID INT;

  SELECT
    IFNULL(SUM(od.Quantity * od.Price), 0.00),
    COUNT(DISTINCT co.OrderID)
  INTO v_TotalSales, v_TotalOrders
  FROM CustomerOrder co
  JOIN OrderDetails od ON co.OrderID = od.OrderID
  WHERE co.StoreID = p_StoreID
    AND DATE(co.OrderDateTime) = p_ReportDate;

  INSERT INTO DailyReport (StoreID, StaffID, ReportDate, TotalSales, TotalOrders)
  VALUES (p_StoreID, p_StaffID, p_ReportDate, v_TotalSales, v_TotalOrders)
  ON DUPLICATE KEY UPDATE
    StaffID = VALUES(StaffID),
    TotalSales = VALUES(TotalSales),
    TotalOrders = VALUES(TotalOrders);

  SELECT ReportID INTO v_ReportID
  FROM DailyReport
  WHERE StoreID = p_StoreID AND ReportDate = p_ReportDate;

  DELETE FROM DailyReportIngredientUsage WHERE ReportID = v_ReportID;

  INSERT INTO DailyReportIngredientUsage (ReportID, IngredientID, QtyUsed)
  SELECT
    v_ReportID,
    it.IngredientID,
    SUM(it.Quantity)
  FROM InventoryTransaction it
  JOIN CustomerOrder co ON it.OrderID = co.OrderID
  WHERE co.StoreID = p_StoreID
    AND DATE(it.TransactionDate) = p_ReportDate
    AND it.TransactionType = 'Stock-Out'
  GROUP BY it.IngredientID;

  SELECT * FROM DailyReport WHERE ReportID = v_ReportID;
  SELECT
    dru.ReportID,
    i.IngredientName,
    dru.QtyUsed,
    i.UnitMeasure
  FROM DailyReportIngredientUsage dru
  JOIN Ingredient i ON dru.IngredientID = i.IngredientID
  WHERE dru.ReportID = v_ReportID;
END //

CREATE EVENT evt_GenerateEndOfDayReport
ON SCHEDULE EVERY 1 DAY
STARTS '2026-12-01 21:05:00'
DO
BEGIN
  CALL sp_GenerateDailyReport(1, NULL, CURDATE());
  CALL sp_GenerateDailyReport(2, NULL, CURDATE());
END //

CREATE EVENT evt_MorningLowStockAudit
ON SCHEDULE EVERY 1 DAY
STARTS '2026-12-01 09:30:00'
DO
BEGIN
  INSERT INTO InventoryTransaction (IngredientID, DeliveryID, OrderID, TransactionType, Quantity, TransactionDate)
  SELECT
    IngredientID,
    NULL,
    NULL,
    'Reorder-Alert',
    CurrentStock,
    NOW()
  FROM Ingredient
  WHERE CurrentStock <= ReorderLevel;
END //

DELIMITER ;

SET GLOBAL event_scheduler = ON;

CREATE USER IF NOT EXISTS 'admin_pizzahouse'@'localhost' IDENTIFIED BY 'ChangeMe_Admin#2026!';
CREATE USER IF NOT EXISTS 'manager_sipocot'@'localhost' IDENTIFIED BY 'ChangeMe_Mgr#2026!';
CREATE USER IF NOT EXISTS 'staff_sipocot'@'localhost' IDENTIFIED BY 'ChangeMe_Staff#2026!';
CREATE USER IF NOT EXISTS 'scheduler_pizzahouse'@'localhost' IDENTIFIED BY 'ChangeMe_Sched#2026!';

GRANT ALL PRIVILEGES ON PizzaHouseDB.* TO 'admin_pizzahouse'@'localhost' WITH GRANT OPTION;
GRANT RELOAD, PROCESS, LOCK TABLES, EVENT, TRIGGER ON *.* TO 'admin_pizzahouse'@'localhost';

GRANT SELECT, INSERT, UPDATE ON PizzaHouseDB.CustomerOrder TO 'manager_sipocot'@'localhost';
GRANT SELECT, INSERT, UPDATE ON PizzaHouseDB.OrderDetails TO 'manager_sipocot'@'localhost';
GRANT SELECT, INSERT, UPDATE ON PizzaHouseDB.Delivery TO 'manager_sipocot'@'localhost';
GRANT SELECT, INSERT, UPDATE ON PizzaHouseDB.InventoryTransaction TO 'manager_sipocot'@'localhost';
GRANT SELECT, INSERT, UPDATE ON PizzaHouseDB.Ingredient TO 'manager_sipocot'@'localhost';
GRANT SELECT, INSERT, UPDATE ON PizzaHouseDB.QualityIssue TO 'manager_sipocot'@'localhost';
GRANT SELECT, INSERT, UPDATE ON PizzaHouseDB.DailyReport TO 'manager_sipocot'@'localhost';
GRANT SELECT, INSERT, UPDATE ON PizzaHouseDB.customer_accout TO 'manager_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.Store TO 'manager_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.Supplier TO 'manager_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.MenuItem TO 'manager_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.MenuItemIngredient TO 'manager_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.DailyReportIngredientUsage TO 'manager_sipocot'@'localhost';
GRANT SELECT (id, account_role, email) ON PizzaHouseDB.staff TO 'manager_sipocot'@'localhost';
GRANT EXECUTE ON PROCEDURE PizzaHouseDB.sp_ProcessCustomerOrder TO 'manager_sipocot'@'localhost';
GRANT EXECUTE ON PROCEDURE PizzaHouseDB.sp_ReceiveDelivery TO 'manager_sipocot'@'localhost';
GRANT EXECUTE ON PROCEDURE PizzaHouseDB.sp_GenerateDailyReport TO 'manager_sipocot'@'localhost';
GRANT EXECUTE ON FUNCTION PizzaHouseDB.fn_GetOrderSubtotal TO 'manager_sipocot'@'localhost';
GRANT EXECUTE ON FUNCTION PizzaHouseDB.fn_GetIngredientNeeded TO 'manager_sipocot'@'localhost';
GRANT EXECUTE ON FUNCTION PizzaHouseDB.fn_HasSufficientStock TO 'manager_sipocot'@'localhost';
GRANT EXECUTE ON FUNCTION PizzaHouseDB.fn_GetDailyBranchSales TO 'manager_sipocot'@'localhost';

GRANT SELECT, INSERT ON PizzaHouseDB.CustomerOrder TO 'staff_sipocot'@'localhost';
GRANT SELECT, INSERT ON PizzaHouseDB.OrderDetails TO 'staff_sipocot'@'localhost';
GRANT SELECT, INSERT ON PizzaHouseDB.Delivery TO 'staff_sipocot'@'localhost';
GRANT SELECT, INSERT ON PizzaHouseDB.InventoryTransaction TO 'staff_sipocot'@'localhost';
GRANT SELECT, INSERT ON PizzaHouseDB.QualityIssue TO 'staff_sipocot'@'localhost';
GRANT SELECT, INSERT, UPDATE ON PizzaHouseDB.customer_accout TO 'staff_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.Ingredient TO 'staff_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.MenuItem TO 'staff_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.MenuItemIngredient TO 'staff_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.Store TO 'staff_sipocot'@'localhost';
GRANT SELECT ON PizzaHouseDB.Supplier TO 'staff_sipocot'@'localhost';
GRANT EXECUTE ON PROCEDURE PizzaHouseDB.sp_ProcessCustomerOrder TO 'staff_sipocot'@'localhost';
GRANT EXECUTE ON PROCEDURE PizzaHouseDB.sp_ReceiveDelivery TO 'staff_sipocot'@'localhost';
GRANT EXECUTE ON FUNCTION PizzaHouseDB.fn_GetOrderSubtotal TO 'staff_sipocot'@'localhost';
GRANT EXECUTE ON FUNCTION PizzaHouseDB.fn_GetIngredientNeeded TO 'staff_sipocot'@'localhost';
GRANT EXECUTE ON FUNCTION PizzaHouseDB.fn_HasSufficientStock TO 'staff_sipocot'@'localhost';

GRANT SELECT ON PizzaHouseDB.CustomerOrder TO 'scheduler_pizzahouse'@'localhost';
GRANT SELECT ON PizzaHouseDB.OrderDetails TO 'scheduler_pizzahouse'@'localhost';
GRANT SELECT, INSERT ON PizzaHouseDB.InventoryTransaction TO 'scheduler_pizzahouse'@'localhost';
GRANT SELECT ON PizzaHouseDB.Ingredient TO 'scheduler_pizzahouse'@'localhost';
GRANT SELECT ON PizzaHouseDB.Store TO 'scheduler_pizzahouse'@'localhost';
GRANT SELECT ON PizzaHouseDB.MenuItem TO 'scheduler_pizzahouse'@'localhost';
GRANT SELECT (id, account_role, email) ON PizzaHouseDB.staff TO 'scheduler_pizzahouse'@'localhost';
GRANT SELECT, INSERT ON PizzaHouseDB.DailyReport TO 'scheduler_pizzahouse'@'localhost';
GRANT SELECT, INSERT ON PizzaHouseDB.DailyReportIngredientUsage TO 'scheduler_pizzahouse'@'localhost';
GRANT EXECUTE ON PROCEDURE PizzaHouseDB.sp_GenerateDailyReport TO 'scheduler_pizzahouse'@'localhost';
GRANT EXECUTE ON FUNCTION PizzaHouseDB.fn_GetDailyBranchSales TO 'scheduler_pizzahouse'@'localhost';

REVOKE DROP, ALTER, GRANT OPTION ON PizzaHouseDB.* FROM 'manager_sipocot'@'localhost';
REVOKE DELETE, UPDATE, DROP, ALTER ON PizzaHouseDB.* FROM 'staff_sipocot'@'localhost';
REVOKE DELETE, DROP, ALTER ON PizzaHouseDB.* FROM 'scheduler_pizzahouse'@'localhost';

FLUSH PRIVILEGES;