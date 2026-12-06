USE PizzaHouseDB;

ALTER TABLE OrderDetails
  ADD COLUMN SizeInches TINYINT UNSIGNED NOT NULL DEFAULT 10,
  ADD COLUMN Crust VARCHAR(30) NOT NULL DEFAULT 'Classic',
  ADD COLUMN Toppings JSON NULL;

CREATE TABLE CustomerFavorite (
  CustomerAccountID INT UNSIGNED NOT NULL,
  MenuItemID INT NOT NULL,
  CreatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (CustomerAccountID, MenuItemID),
  CONSTRAINT fk_customer_favorite_account
    FOREIGN KEY (CustomerAccountID) REFERENCES customer_accout(id) ON DELETE CASCADE,
  CONSTRAINT fk_customer_favorite_menu_item
    FOREIGN KEY (MenuItemID) REFERENCES MenuItem(MenuItemID) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE CustomerCartDraft (
  CustomerAccountID INT UNSIGNED NOT NULL PRIMARY KEY,
  Draft JSON NOT NULL,
  UpdatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT fk_customer_cart_draft_account
    FOREIGN KEY (CustomerAccountID) REFERENCES customer_accout(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE MenuCustomizationOption (
  OptionID INT AUTO_INCREMENT PRIMARY KEY,
  OptionType VARCHAR(20) NOT NULL,
  OptionName VARCHAR(50) NOT NULL,
  PriceDelta DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  IsActive BOOLEAN NOT NULL DEFAULT TRUE,
  UNIQUE KEY uq_menu_customization_option (OptionType, OptionName),
  CONSTRAINT chk_menu_customization_type CHECK (OptionType IN ('size', 'crust', 'topping')),
  CONSTRAINT chk_menu_customization_price CHECK (PriceDelta >= 0)
) ENGINE=InnoDB;

INSERT INTO MenuCustomizationOption (OptionType, OptionName, PriceDelta) VALUES
  ('size', '10', 0.00),
  ('size', '12', 80.00),
  ('size', '14', 160.00),
  ('crust', 'Classic', 0.00),
  ('crust', 'Thin', 0.00),
  ('crust', 'Cheese-stuffed', 50.00),
  ('topping', 'Extra cheese', 25.00),
  ('topping', 'Mushrooms', 25.00),
  ('topping', 'Pepperoni', 25.00);

UPDATE CustomerOrder
SET PaymentStatus = 'Unpaid; payment was not processed'
WHERE PaymentMethod IN ('GCash', 'Maya', 'PayPal')
  AND PaymentStatus LIKE '%not processed%';
