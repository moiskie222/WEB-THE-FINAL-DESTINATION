USE PizzaHouseDB;

ALTER TABLE customer_accout
  ADD COLUMN middle_name VARCHAR(100) NULL,
  ADD COLUMN password_hash VARCHAR(255) NULL;

ALTER TABLE CustomerOrder
  ADD COLUMN Reference VARCHAR(32) NULL,
  ADD COLUMN DeliveryLocation VARCHAR(255) NOT NULL DEFAULT '',
  ADD COLUMN Notes TEXT NULL,
  ADD COLUMN PaymentMethod VARCHAR(50) NOT NULL DEFAULT 'Cash',
  ADD COLUMN PaymentStatus VARCHAR(100) NOT NULL DEFAULT 'Pending',
  ADD COLUMN Status VARCHAR(50) NOT NULL DEFAULT 'Received',
  ADD UNIQUE KEY uq_customer_order_reference (Reference);

CREATE TABLE CustomerFeedback (
  FeedbackID INT AUTO_INCREMENT PRIMARY KEY,
  CustomerName VARCHAR(100) NOT NULL,
  Email VARCHAR(254) NOT NULL,
  Rating TINYINT UNSIGNED NOT NULL,
  Branch VARCHAR(100) NOT NULL,
  Topic VARCHAR(50) NOT NULL,
  OrderReference VARCHAR(32) NULL,
  Message TEXT NOT NULL,
  IsPublic BOOLEAN NOT NULL DEFAULT FALSE,
  Status VARCHAR(30) NOT NULL DEFAULT 'Pending',
  StaffResponse TEXT NULL,
  SubmittedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_customer_feedback_rating CHECK (Rating BETWEEN 1 AND 5),
  CONSTRAINT chk_customer_feedback_status CHECK (Status IN ('Pending', 'In progress', 'Resolved')),
  INDEX idx_customer_feedback_public_date (IsPublic, SubmittedAt)
) ENGINE=InnoDB;
