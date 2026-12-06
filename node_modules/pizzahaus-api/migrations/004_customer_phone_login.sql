USE PizzaHouseDB;

ALTER TABLE customer_accout
  MODIFY `number` VARCHAR(50) NULL;

UPDATE customer_accout
SET `number` = NULLIF(REGEXP_REPLACE(`number`, '[^0-9]', ''), '');

ALTER TABLE customer_accout
  ADD UNIQUE KEY uq_customer_accout_number (`number`);
