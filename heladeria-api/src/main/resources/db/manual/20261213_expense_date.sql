SET @expense_date_column_exists = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'expense'
      AND column_name = 'expense_date'
);

SET @expense_date_ddl = IF(
    @expense_date_column_exists = 0,
    'ALTER TABLE expense ADD COLUMN expense_date DATE NULL',
    'SELECT 1'
);

PREPARE expense_date_stmt FROM @expense_date_ddl;
EXECUTE expense_date_stmt;
DEALLOCATE PREPARE expense_date_stmt;

UPDATE expense
SET expense_date = DATE(created_at)
WHERE expense_date IS NULL;