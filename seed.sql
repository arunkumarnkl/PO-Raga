-- Sample Normalized Seed Data for Ragasaan PO D1
INSERT OR REPLACE INTO po_settings (setting_key, setting_value) VALUES
('Tables_Per_Guests', '12'),
('Default_VAT_Percent', '20'),
('Breakfast_Juice_ID', '72'),
('Company_Name', 'Ragasaan');

INSERT OR REPLACE INTO ingredients (id, name, category, base_unit, unit_size, yield_pct, pack_qty, order_unit_label, unit_price, price_basis, source) VALUES
(1, 'Ginger Ale', 'Mixers-Plastic Btls', 'ml', 1000, 1.0, 6, 'Case', 9.00, 'Pack', 'Supplier'),
(2, 'Tonic Water', 'Mixers-Plastic Btls', 'ml', 1000, 1.0, 6, 'Case', 9.00, 'Pack', 'Supplier'),
(3, 'Soda Water', 'Mixers-Plastic Btls', 'ml', 1000, 1.0, 6, 'Case', 8.00, 'Pack', 'Supplier'),
(50, 'Evian Water (PET)', 'Water', 'ml', 330, 1.0, 24, 'Case', 12.00, 'Pack', 'Supplier'),
(54, 'Hildon Still Water', 'Water', 'ml', 1000, 1.0, 12, 'Case', 14.00, 'Pack', 'Supplier'),
(55, 'Hildon Sparkling Water', 'Water', 'ml', 1000, 1.0, 12, 'Case', 14.00, 'Pack', 'Supplier'),
(70, 'Tropical Juice', 'Juices', 'ml', 1000, 1.0, 12, 'Case', 14.50, 'Pack', 'Supplier'),
(72, 'Orange Juice', 'Juices', 'ml', 1000, 1.0, 12, 'Case', 15.00, 'Pack', 'Supplier'),
(100, 'Coke', 'SoftDrinks Plastic Big', 'ml', 1750, 1.0, 6, 'Case', 12.00, 'Pack', 'Supplier'),
(101, 'Coke Zero', 'SoftDrinks Plastic Big', 'ml', 1750, 1.0, 6, 'Case', 12.00, 'Pack', 'Supplier'),
(102, 'Lemonade', 'SoftDrinks Plastic Big', 'ml', 1750, 1.0, 6, 'Case', 11.50, 'Pack', 'Supplier'),
(151, 'Fresh Lime', 'Garnish', 'pc', 1, 1.0, 1, 'Each', 0.25, 'Single', 'Supplier'),
(700, 'Absolut Vodka', 'Spirits', 'ml', 750, 1.0, 1, 'Bottle', 18.50, 'Single', 'Majestics'),
(757, 'Gordons Gin', 'Spirits', 'ml', 750, 1.0, 1, 'Bottle', 16.00, 'Single', 'Majestics'),
(800, 'Bacardi White Rum', 'Spirits', 'ml', 750, 1.0, 1, 'Bottle', 17.00, 'Single', 'Majestics');
