-- Índices aditivos para las consultas de la ficha comercial por cliente.
CREATE INDEX IF NOT EXISTS idx_orders_customer_updated
  ON orders (customer_id, updated_at DESC, id ASC);

CREATE INDEX IF NOT EXISTS idx_quotes_customer_updated
  ON quotes (customer_id, updated_at DESC, id ASC);

CREATE INDEX IF NOT EXISTS idx_payments_order_received
  ON payments (order_id, received_at DESC, id ASC);
