-- =====================================================================
--  EcoPuntos - Actualización: restar puntos, eliminar recompensas, eliminar cuenta
--  Importar en phpMyAdmin con la base "ecopuntos" ya creada (pestaña Importar).
--  NO borra datos. Es seguro ejecutarlo más de una vez (revisa si cada cambio ya existe).
-- =====================================================================
USE ecopuntos;

-- 1) RESTAR PUNTOS: nuevo tipo de movimiento 'resta' en el libro de movimientos.
ALTER TABLE point_transactions
  MODIFY type ENUM('asignacion','canje','reembolso','resta') NOT NULL;

-- 2) ELIMINAR RECOMPENSAS: quién creó la recompensa y marca de "eliminada" (borrado lógico).
SET @q := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rewards' AND COLUMN_NAME = 'created_by') = 0,
  'ALTER TABLE rewards ADD COLUMN created_by INT UNSIGNED NULL AFTER is_active, ADD CONSTRAINT fk_rewards_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL',
  'SELECT ''created_by ya existe'' AS info');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rewards' AND COLUMN_NAME = 'is_deleted') = 0,
  'ALTER TABLE rewards ADD COLUMN is_deleted TINYINT(1) NOT NULL DEFAULT 0 AFTER is_active',
  'SELECT ''is_deleted ya existe'' AS info');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- El nombre debe ser único solo entre recompensas NO eliminadas (así se puede reutilizar un nombre).
SET @q := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rewards' AND COLUMN_NAME = 'active_name') = 0,
  'ALTER TABLE rewards ADD COLUMN active_name VARCHAR(80) GENERATED ALWAYS AS (IF(is_deleted = 0, name, NULL)) STORED',
  'SELECT ''active_name ya existe'' AS info');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rewards' AND INDEX_NAME = 'uq_rewards_active_name') = 0,
  'ALTER TABLE rewards ADD UNIQUE KEY uq_rewards_active_name (active_name)',
  'SELECT ''uq_rewards_active_name ya existe'' AS info');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

SET @q := IF((SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'rewards' AND INDEX_NAME = 'uq_rewards_name') > 0,
  'ALTER TABLE rewards DROP INDEX uq_rewards_name',
  'SELECT ''uq_rewards_name ya fue reemplazado'' AS info');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;

-- 3) ELIMINAR CUENTA: fecha de eliminación (las cuentas de alumno se anonimizan, no se borran).
SET @q := IF((SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'users' AND COLUMN_NAME = 'deleted_at') = 0,
  'ALTER TABLE users ADD COLUMN deleted_at TIMESTAMP NULL DEFAULT NULL AFTER created_at',
  'SELECT ''deleted_at ya existe'' AS info');
PREPARE s FROM @q; EXECUTE s; DEALLOCATE PREPARE s;
