ALTER TABLE customers
ADD COLUMN whatsapp_available INTEGER NOT NULL DEFAULT 0
CHECK (whatsapp_available IN (0, 1));

UPDATE customers
SET whatsapp_available = 1
WHERE whatsapp_phone IS NOT NULL AND trim(whatsapp_phone) <> '';

WITH candidates AS (
  SELECT
    rowid AS customer_rowid,
    trim(whatsapp_phone) AS trimmed,
    replace(
      replace(
        replace(
          replace(trim(whatsapp_phone), ' ', ''),
          '-',
          ''
        ),
        '(',
        ''
      ),
      ')',
      ''
    ) AS cleaned
  FROM customers
  WHERE (phone IS NULL OR trim(phone) = '')
    AND whatsapp_phone IS NOT NULL
    AND trim(whatsapp_phone) <> ''
),
valid_inputs AS (
  SELECT
    customer_rowid,
    cleaned
  FROM candidates
  WHERE trimmed NOT GLOB '*[^0-9 ()+-]*'
    AND (
      instr(trimmed, '+') = 0
      OR (
        substr(trimmed, 1, 1) = '+'
        AND instr(substr(trimmed, 2), '+') = 0
      )
    )
),
normalized AS (
  SELECT
    customer_rowid,
    CASE
      WHEN substr(cleaned, 1, 1) = '+' THEN cleaned
      WHEN substr(cleaned, 1, 1) = '0' THEN '+58' || substr(cleaned, 2)
      WHEN substr(cleaned, 1, 2) = '58' THEN '+' || cleaned
      ELSE NULL
    END AS candidate
  FROM valid_inputs
),
validated AS (
  SELECT
    customer_rowid,
    CASE
      WHEN candidate IS NOT NULL
        AND substr(candidate, 1, 1) = '+'
        AND substr(candidate, 2, 1) GLOB '[1-9]'
        AND length(substr(candidate, 2)) BETWEEN 8 AND 15
        AND substr(candidate, 2) NOT GLOB '*[^0-9]*'
      THEN candidate
      ELSE NULL
    END AS phone
  FROM normalized
)
UPDATE customers
SET phone = (
  SELECT phone
  FROM validated
  WHERE validated.customer_rowid = customers.rowid
)
WHERE rowid IN (SELECT customer_rowid FROM validated);
