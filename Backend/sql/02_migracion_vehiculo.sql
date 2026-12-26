-- =====================================================================
-- MIGRACION para bases creadas con el RentDrive.sql del 22 de diciembre
-- (donde la placa ya es UNIQUE y la marca se puede repetir).
-- Si instalas desde cero con RentDrive.sql NO necesitas ejecutarla.
-- =====================================================================
USE RentDrive;

-- Antes de ejecutarla, revisa que no haya estados distintos a los permitidos:
--   SELECT id_vehiculo, estado FROM vehiculo
--   WHERE estado NOT IN ('disponible','alquilado','mantenimiento');
ALTER TABLE vehiculo
  ADD CONSTRAINT chk_vehiculo_estado CHECK (estado IN ('disponible','alquilado','mantenimiento'));
