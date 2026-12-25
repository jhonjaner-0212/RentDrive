-- Datos de ejemplo para probar el catalogo (precios en COP).
USE RentDrive;

INSERT INTO vehiculo (marca, placa, modelo, precio_hora, precio_dia, estado) VALUES
('Toyota',    'ABC123', 'Corolla 2022',        15000,  90000, 'disponible'),
('Toyota',    'DEF456', 'Hilux 2023',          22000, 140000, 'disponible'),
('Mazda',     'GHI789', 'Mazda 3 Touring',     16000,  95000, 'disponible'),
('Mazda',     'JKL012', 'CX-30 2023',          20000, 125000, 'alquilado'),
('Renault',   'MNO345', 'Duster 2021',         14000,  85000, 'disponible'),
('Renault',   'PQR678', 'Logan 2020',          10000,  60000, 'mantenimiento'),
('Chevrolet', 'STU901', 'Onix Turbo',          12000,  72000, 'disponible'),
('Chevrolet', 'VWX234', 'Tracker 2022',        17000, 105000, 'disponible'),
('Kia',       'YZA567', 'Sportage 2023',       21000, 135000, 'disponible'),
('Kia',       'BCD890', 'Picanto 2022',         9000,  55000, 'alquilado'),
('Nissan',    'EFG123', 'Kicks 2022',          15000,  92000, 'disponible'),
('Volkswagen','HIJ456', 'T-Cross 2023',        18000, 110000, 'disponible');
