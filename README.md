# EcoPuntos — Sistema web escolar (CBTa 197)

Plataforma donde los alumnos ganan puntos por participar en actividades de la escuela y los canjean por recompensas.
Stack: **HTML/CSS/JS vanilla** + **Node.js/Express** + **MySQL** (compatible con phpMyAdmin).

## Instalación

Requisitos: Node.js 18+ y MySQL/MariaDB (por ejemplo XAMPP).

1. **Base de datos.** En phpMyAdmin → pestaña *Importar* → elige `database/ecopuntos.sql` y, justo después, `database/actualizacion_ecopuntos.sql`. Crea la BD `ecopuntos`,
   todas las tablas y datos iniciales (5 recompensas de ejemplo y 2 ajustes). Es seguro volver a importarlo: no borra datos.
2. **Variables de entorno.** Copia `.env.example` a `.env` y completa:
   - `DB_USER` / `DB_PASSWORD` (en XAMPP: `root` y vacío).
   - `JWT_SECRET`: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`
   - `TEACHER_AUTH_CODE`: el código privado para registrar maestros. Solo vive en `.env` (nunca llega al navegador).
3. **Dependencias y arranque:**
   ```bash
   npm install
   npm start          # o: npm run dev (reinicia al guardar)
   ```
4. Abre http://localhost:3000

Primer uso: registra una cuenta de **maestro** (con el código), crea un grupo, copia su código de invitación y registra
una cuenta de **alumno** en otra ventana/navegador para unirlo al grupo, asignarle puntos y canjear.

## Roles y decisión sobre el rol administrativo

Se mantienen solo dos roles: **alumno** y **maestro**. La administración de recompensas y la verificación/entrega de canjes
la realizan los **maestros**, que ya están protegidos por el código de autorización (por eso es importante guardarlo bien).
Si más adelante quieres que solo dirección administre la tienda, basta añadir el valor `'admin'` al ENUM `users.role`,
una tabla/flag para él y cambiar `requireRole('maestro')` por `requireRole('admin')` en el router `/api/manage`.

## Reglas de negocio importantes

- Los puntos pertenecen **solo al alumno** (`students.points_balance` disponibles y `points_earned` acumulados).
  El puntaje de un grupo se calcula en cada consulta sumando los puntos acumulados de sus integrantes.
- **Rankings** usan puntos *acumulados*: canjear una recompensa no te baja de posición.
- Un alumno solo puede estar en **un** grupo (`group_members.student_id` es UNIQUE).
- Reducir la capacidad de un grupo **no expulsa** a nadie: solo bloquea nuevos ingresos.
- Quitar a un alumno del grupo conserva sus puntos e historial.
- Canje: transacción MySQL con bloqueo de filas (`FOR UPDATE`), validación de saldo y existencias, descuento condicionado
  (`WHERE points_balance >= costo`), código único `ECO-XXXX-XXXX` y llave de idempotencia (`request_id`) contra dobles clics.
- Entregar un canje es un `UPDATE ... WHERE status='pendiente'`: un código usado no puede volver a entregarse.
- Cancelar un canje pendiente reembolsa puntos y existencia (queda registrado como movimiento “reembolso”).
- Máximo de puntos por asignación (500) y capacidad máxima de grupo (100) se configuran en la tabla `settings`.

## Seguridad

bcrypt (12 rondas, paquete `bcryptjs`) · sesión en cookie `httpOnly` + `SameSite=Strict` (JWT con expiración; el rol se
lee siempre de la BD) · consultas parametrizadas · validación en servidor de todo (correo `@cbta197.net`, números,
longitudes) · control de acceso por rol y por propiedad del grupo · limitador de intentos en login/registro · Helmet (CSP,
cabeceras) · comprobación de origen en peticiones que modifican datos · errores internos sin detalles al cliente ·
subida de imágenes limitada a JPG/PNG/WEBP de 2 MB con nombres aleatorios · páginas privadas protegidas desde el servidor.

En producción usa HTTPS y define `NODE_ENV=production` y `COOKIE_SECURE=true`.

## Estructura

```
database/ecopuntos.sql        Esquema + datos iniciales
backend/src/
  config/       env.js (variables), db.js (pool MySQL y transacciones)
  middleware/   auth (sesión, roles), errorHandler, upload
  routes/       index.js (todas las rutas /api)
  controllers/  capa HTTP delgada
  services/     reglas de negocio y transacciones
  models/       consultas SQL
  utils/        validadores, códigos, errores
frontend/
  public/       index, login, register, css/, js/, img/, uploads/
  views/        alumno.html y maestro.html (solo se sirven con sesión del rol correcto)
```

## Sobre la verificación

Se comprobó la sintaxis de todos los archivos JS y se probó con una base simulada la lógica de validadores, generación de
códigos y el flujo completo de canje (saldo, existencias, doble envío, reembolso). **No se pudo ejecutar contra un MySQL
real ni abrir el sitio en un navegador** en el entorno donde se generó, así que el primer arranque en tu equipo es la
prueba definitiva. Si algo falla, el mensaje de la consola indica la causa (variables de `.env` faltantes o conexión a MySQL).
Los rankings usan funciones de ventana: requieren MySQL 8+ o MariaDB 10.2+ (XAMPP reciente cumple).

## Actualización: restar puntos, eliminar recompensas y eliminar cuenta

- **Restar puntos** (maestro → *Asignar / restar*): se descuenta del saldo y de los puntos acumulados del alumno (por eso el ranking baja)
  y queda como un movimiento independiente de tipo `resta` con monto negativo. No puede superar los puntos disponibles.
- **Eliminar recompensa**: solo el maestro que la creó (las recompensas sin dueño las puede eliminar cualquier maestro). Se cancelan los canjes
  pendientes con reembolso de puntos. Sin canjes asociados se borra la fila; con canjes se marca como eliminada para conservar los historiales.
- **Eliminar cuenta** (alumno y maestro, con contraseña): el alumno se anonimiza (historial conservado, sin datos personales, fuera de grupos y rankings);
  el maestro se elimina junto con sus grupos. Todo en una transacción.
- Si ya tenías la base instalada, basta importar `database/actualizacion_ecopuntos.sql` (no borra datos y se puede repetir sin problema).

## Despliegue en la nube

Consulta `GUIA_NUBE.md` (Render para la app + base MariaDB en la nube). Resumen: importa `database/ecopuntos_nube.sql`
en la base, crea un servicio web en Render conectado al repositorio y define las variables `DATABASE_URL`, `JWT_SECRET`,
`TEACHER_AUTH_CODE`, `NODE_ENV=production` y `COOKIE_SECURE=true`.
