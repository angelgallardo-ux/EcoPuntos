-- =====================================================================
--  EcoPuntos - Esquema COMPLETO y actualizado para la nube (MariaDB 10.4+ / MySQL 8)
--  Incluye todas las funciones: restar puntos, eliminar recompensas y cuentas, etc.
--  NO crea ni selecciona ninguna base: se ejecuta sobre la base que ya tienes (en Enzonic: "main").
--  Para una base NUEVA y vacía. Si algo falla a la mitad, borra las tablas creadas y repite.
-- =====================================================================
SET NAMES utf8mb4;

-- Cuentas de acceso (alumnos y maestros). Las cuentas de alumno eliminadas se anonimizan (is_active = 0).
CREATE TABLE IF NOT EXISTS users (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT,
  role          ENUM('alumno','maestro') NOT NULL,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  is_active     TINYINT(1) NOT NULL DEFAULT 1,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  deleted_at    TIMESTAMP NULL DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_users_email (email),
  KEY idx_users_role (role)
) ENGINE=InnoDB;

-- Los puntos pertenecen SIEMPRE al alumno, nunca al grupo.
--   points_balance: puntos disponibles para canjear   |   points_earned: acumulados (base de los rankings)
CREATE TABLE IF NOT EXISTS students (
  user_id        INT UNSIGNED NOT NULL,
  control_number VARCHAR(20) NOT NULL,
  school_group   VARCHAR(20) NOT NULL,
  points_balance INT UNSIGNED NOT NULL DEFAULT 0,
  points_earned  INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id),
  UNIQUE KEY uq_students_control (control_number),
  KEY idx_students_school_group (school_group),
  KEY idx_students_earned (points_earned),
  CONSTRAINT fk_students_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT chk_students_points CHECK (points_balance <= points_earned)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS teachers (
  user_id   INT UNSIGNED NOT NULL,
  work_area VARCHAR(100) NOT NULL,
  PRIMARY KEY (user_id),
  CONSTRAINT fk_teachers_user FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Grupos creados por maestros ("grupos" porque GROUPS es palabra reservada)
CREATE TABLE IF NOT EXISTS grupos (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  teacher_id   INT UNSIGNED NOT NULL,
  name         VARCHAR(60) NOT NULL,
  description  VARCHAR(255) NULL,
  max_members  SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  invite_code  CHAR(8) NOT NULL,
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_grupos_invite (invite_code),
  UNIQUE KEY uq_grupos_teacher_name (teacher_id, name),
  CONSTRAINT fk_grupos_teacher FOREIGN KEY (teacher_id) REFERENCES teachers (user_id) ON DELETE RESTRICT,
  CONSTRAINT chk_grupos_max CHECK (max_members >= 1)
) ENGINE=InnoDB;

-- Un alumno solo puede estar en un grupo: student_id es UNIQUE.
CREATE TABLE IF NOT EXISTS group_members (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  group_id   INT UNSIGNED NOT NULL,
  student_id INT UNSIGNED NOT NULL,
  joined_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uq_member_student (student_id),
  KEY idx_member_group (group_id),
  CONSTRAINT fk_member_group   FOREIGN KEY (group_id)   REFERENCES grupos (id) ON DELETE CASCADE,
  CONSTRAINT fk_member_student FOREIGN KEY (student_id) REFERENCES students (user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- Recompensas. created_by = maestro que la creó (NULL = sin dueño). is_deleted = borrado lógico (conserva historiales).
-- active_name hace que el nombre sea único solo entre las recompensas NO eliminadas.
CREATE TABLE IF NOT EXISTS rewards (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  name        VARCHAR(80) NOT NULL,
  description VARCHAR(500) NOT NULL DEFAULT '',
  image_url   VARCHAR(255) NULL,
  cost_points INT UNSIGNED NOT NULL,
  stock       INT UNSIGNED NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1,
  is_deleted  TINYINT(1) NOT NULL DEFAULT 0,
  created_by  INT UNSIGNED NULL,
  created_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at  TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  active_name VARCHAR(80) GENERATED ALWAYS AS (IF(is_deleted = 0, name, NULL)) STORED,
  PRIMARY KEY (id),
  UNIQUE KEY uq_rewards_active_name (active_name),
  KEY idx_rewards_active (is_active),
  CONSTRAINT fk_rewards_creator FOREIGN KEY (created_by) REFERENCES users (id) ON DELETE SET NULL,
  CONSTRAINT chk_rewards_cost CHECK (cost_points >= 1)
) ENGINE=InnoDB;

-- Canjes. request_id evita que un doble clic genere dos canjes por la misma operación.
CREATE TABLE IF NOT EXISTS redemptions (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id   INT UNSIGNED NOT NULL,
  reward_id    INT UNSIGNED NOT NULL,
  points_spent INT UNSIGNED NOT NULL,
  code         VARCHAR(16) NOT NULL,
  request_id   CHAR(36) NULL,
  status       ENUM('pendiente','entregado','cancelado') NOT NULL DEFAULT 'pendiente',
  created_at   TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  delivered_at TIMESTAMP NULL DEFAULT NULL,
  delivered_by INT UNSIGNED NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uq_redemptions_code (code),
  UNIQUE KEY uq_redemptions_request (student_id, request_id),
  KEY idx_redemptions_status (status, created_at),
  KEY idx_redemptions_student (student_id, created_at),
  KEY idx_redemptions_reward (reward_id),
  CONSTRAINT fk_red_student FOREIGN KEY (student_id)   REFERENCES students (user_id) ON DELETE RESTRICT,
  CONSTRAINT fk_red_reward  FOREIGN KEY (reward_id)    REFERENCES rewards (id)       ON DELETE RESTRICT,
  CONSTRAINT fk_red_teacher FOREIGN KEY (delivered_by) REFERENCES users (id)         ON DELETE SET NULL
) ENGINE=InnoDB;

-- Libro de movimientos de puntos (amount con signo): asignación, resta, canje y reembolso.
CREATE TABLE IF NOT EXISTS point_transactions (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  student_id    INT UNSIGNED NOT NULL,
  teacher_id    INT UNSIGNED NULL,
  group_id      INT UNSIGNED NULL,
  redemption_id INT UNSIGNED NULL,
  type          ENUM('asignacion','canje','reembolso','resta') NOT NULL,
  amount        INT NOT NULL,
  reason        VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_pt_student (student_id, created_at),
  KEY idx_pt_teacher (teacher_id, created_at),
  CONSTRAINT fk_pt_student    FOREIGN KEY (student_id)    REFERENCES students (user_id)    ON DELETE CASCADE,
  CONSTRAINT fk_pt_teacher    FOREIGN KEY (teacher_id)    REFERENCES users (id)            ON DELETE SET NULL,
  CONSTRAINT fk_pt_group      FOREIGN KEY (group_id)      REFERENCES grupos (id)           ON DELETE SET NULL,
  CONSTRAINT fk_pt_redemption FOREIGN KEY (redemption_id) REFERENCES redemptions (id)      ON DELETE SET NULL,
  CONSTRAINT chk_pt_amount CHECK (amount <> 0)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settings (
  setting_key   VARCHAR(50)  NOT NULL,
  setting_value VARCHAR(255) NOT NULL,
  description   VARCHAR(255) NULL,
  PRIMARY KEY (setting_key)
) ENGINE=InnoDB;

-- ---------------------------- Datos iniciales ----------------------------
INSERT IGNORE INTO settings (setting_key, setting_value, description) VALUES
  ('max_points_per_assignment', '500', 'Máximo de puntos que un maestro puede asignar en una sola operación'),
  ('max_group_capacity',        '100', 'Capacidad máxima permitida al crear o editar un grupo');

INSERT IGNORE INTO rewards (name, description, image_url, cost_points, stock, is_active) VALUES
  ('Libreta ecológica',  'Libreta de 80 hojas elaborada con papel reciclado.',                 '/img/rewards/libreta.svg',  80, 25, 1),
  ('Botella reutilizable','Botella de acero inoxidable para reducir el uso de plástico.',       '/img/rewards/botella.svg', 150, 15, 1),
  ('Planta de interior', 'Pequeña planta en maceta para decorar tu espacio de estudio.',        '/img/rewards/planta.svg',  120, 20, 1),
  ('Bolsa de tela',      'Bolsa resistente y reutilizable con el logotipo de EcoPuntos.',       '/img/rewards/bolsa.svg',    60, 30, 1),
  ('Pase de salida temprana','Permiso para salir 15 minutos antes (sujeto a aprobación en dirección).','/img/rewards/pase.svg', 200, 10, 1);
