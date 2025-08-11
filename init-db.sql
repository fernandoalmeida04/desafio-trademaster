-- Create sample products for testing
INSERT INTO products (id, sku, name, description, price, quantity, "minimumStock", "maximumStock", status, categories, "createdAt", "updatedAt") VALUES
  (gen_random_uuid(), 'LAPTOP-001', 'Gaming Laptop', 'High-performance gaming laptop', 1299.99, 15, 5, 50, 'active', ARRAY['electronics', 'computers'], NOW(), NOW()),
  (gen_random_uuid(), 'MOUSE-001', 'Wireless Mouse', 'Ergonomic wireless mouse', 29.99, 120, 20, 200, 'active', ARRAY['electronics', 'accessories'], NOW(), NOW()),
  (gen_random_uuid(), 'KEYBOARD-001', 'Mechanical Keyboard', 'RGB mechanical keyboard', 79.99, 85, 15, 150, 'active', ARRAY['electronics', 'accessories'], NOW(), NOW()),
  (gen_random_uuid(), 'MONITOR-001', '4K Monitor', '27-inch 4K gaming monitor', 399.99, 8, 10, 30, 'active', ARRAY['electronics', 'displays'], NOW(), NOW()),
  (gen_random_uuid(), 'HEADSET-001', 'Gaming Headset', 'Noise-cancelling gaming headset', 149.99, 3, 10, 80, 'active', ARRAY['electronics', 'audio'], NOW(), NOW()),
  (gen_random_uuid(), 'CHAIR-001', 'Gaming Chair', 'Ergonomic gaming chair', 249.99, 12, 8, 25, 'active', ARRAY['furniture', 'gaming'], NOW(), NOW());

-- This script will be executed when the database is first created
