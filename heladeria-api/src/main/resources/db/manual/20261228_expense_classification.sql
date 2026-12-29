SET @expense_classification_column_exists = (
    SELECT COUNT(*)
    FROM information_schema.columns
    WHERE table_schema = DATABASE()
      AND table_name = 'expense'
      AND column_name = 'classification'
);

SET @expense_classification_ddl = IF(
    @expense_classification_column_exists = 0,
    'ALTER TABLE expense ADD COLUMN classification ENUM(''SALARIOS'',''PAGOS'',''PRODUCTO'',''OTROS'') NULL',
    'SELECT 1'
);

PREPARE expense_classification_stmt FROM @expense_classification_ddl;
EXECUTE expense_classification_stmt;
DEALLOCATE PREPARE expense_classification_stmt;
