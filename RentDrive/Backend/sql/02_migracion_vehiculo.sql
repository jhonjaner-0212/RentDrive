-- =====================================================================
-- MIGRACION para bases de datos YA creadas con el esquema anterior.
-- (Si instalas desde cero con RentDrive.sql NO necesitas ejecutarla.)
--
-- Problema detectado en QA:
--   * marca tenia UNIQUE  -> no se podian registrar 2 vehiculos de la misma marca.
--   * placa NO era UNIQUE -> se aceptaban placas duplicadas.
--   * estado sin restriccion -> cualquier texto era valido.
-- =====================================================================
USE RentDrive;

-- 1) La marca puede repetirse. En MySQL/MariaDB el indice UNIQUE se llama 'marca'.
ALTER TABLE vehiculo DROP INDEX marca;

-- 2) Antes de hacer unica la placa, revisa que no haya duplicadas:
--    SELECT placa, COUNT(*) FROM vehiculo GROUP BY placa HAVING COUNT(*) > 1;
ALTER TABLE vehiculo ADD CONSTRAINT uq_vehiculo_placa UNIQUE (placa);

-- 3) Estados permitidos
ALTER TABLE vehiculo
  ADD CONSTRAINT chk_vehiculo_estado CHECK (estado IN ('disponible','alquilado','mantenimiento'));
