# Guía: subir EcoPuntos a la nube (Render + base de datos Enzonic)

> Los nombres de botones de Render y Enzonic pueden variar un poco con el tiempo; los pasos son los mismos.

## 0. Antes de empezar
- Sube estos cambios a GitHub (`git add .`, `git commit -m "Preparado para la nube"`, `git push`).
- **Nunca** subas el archivo `.env` ni pegues tu contraseña de la base en el chat, en GitHub o en capturas.

## 1. Preparar la base de datos (Enzonic)
1. Entra a tu base `ecopuntos-db` → pestaña **Conectar**. Ahí está la **cadena de conexión** (usa el ojo para ver la contraseña).
2. Abre la pestaña **Editor SQL**, pega TODO el contenido de `database/ecopuntos_nube.sql` y ejecútalo.
   - Si el editor responde `Error 1792: Cannot execute statement in a READ ONLY transaction`, es de solo lectura. Usa el importador local (desde la carpeta del proyecto, en PowerShell; la contraseña va entre comillas simples):
     ```
     $env:DATABASE_URL='mysql://USUARIO:CONTRASEÑA@HOST:3306/main?ssl-mode=REQUIRED'
     node scripts/importar-sql.js database/ecopuntos_nube.sql
     Remove-Item Env:DATABASE_URL
     ```
     Debe mostrar 12 líneas "OK" y la lista de 9 tablas. Es seguro repetirlo.
   - Alternativa: HeidiSQL o DBeaver con host, puerto 3306, usuario, contraseña y **SSL activado**.
3. En la pestaña **Tablas** deben aparecer 9 tablas: `users`, `students`, `teachers`, `grupos`, `group_members`, `rewards`, `redemptions`, `point_transactions`, `settings`.
4. Importa este archivo **solo una vez**. No importes `ecopuntos.sql` ni `actualizacion_ecopuntos.sql` (son para XAMPP).

## 2. Crear el servicio en Render
1. Entra a render.com con tu cuenta de GitHub → **New +** → **Web Service** → elige el repositorio de EcoPuntos.
2. Configura:
   - **Runtime / Language:** Node
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free
   - **Region:** una de Estados Unidos (tu base está en Estados Unidos; así responde más rápido)
3. En **Environment Variables** agrega:

| Variable | Valor |
|---|---|
| `DATABASE_URL` | La cadena de conexión completa de Enzonic (con la contraseña real) |
| `NODE_ENV` | `production` |
| `COOKIE_SECURE` | `true` |
| `JWT_SECRET` | Texto aleatorio de 32+ caracteres. Genéralo con: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `TEACHER_AUTH_CODE` | Un código NUEVO que solo conozcan los maestros (no uses el de pruebas) |

   No agregues `PORT`: Render lo pone solo.
4. Pulsa **Create Web Service** y espera a que el despliegue termine (unos minutos). En los **Logs** debe aparecer
   `EcoPuntos listo en el puerto ...` y `Conexión a la base de datos lista.`

## 3. Probar
1. Abre la URL de tu servicio (`https://algo.onrender.com`).
2. Regístrate como **maestro** con el código nuevo, crea un grupo, regístrate como alumno (otro navegador), únete con el código,
   asígnale puntos y canjea una recompensa. Verifica el código desde el maestro.
3. Visita `https://TU-APP.onrender.com/api/health`: debe responder `{"ok":true}` (comprueba app y base a la vez).

## 4. Para el día de la exposición
- La app gratuita **se duerme a los 15 min** sin visitas y la base a los **5 min**. Abre el sitio **10 minutos antes** y navega un poco.
- Para mantenerlo despierto durante la expo, crea un monitor gratuito (por ejemplo en cron-job.org o UptimeRobot) que visite
  `/api/health` **cada 4 minutos**. Desactívalo después.
- Las imágenes que subas a recompensas se **borran cuando Render reinicia**; la tarjeta mostrará la imagen por defecto. Sube las tuyas poco antes de exponer.
- La base conserva **copias solo 1 día**: no dependas de ella para guardar datos importantes. Evita crear cuentas de prueba que quieras conservar.

## 5. Si algo falla (mira los *Logs* de Render)
| Mensaje | Causa probable |
|---|---|
| `Faltan variables de entorno: ...` | Falta alguna variable del paso 2.3 |
| `Access denied for user` | Usuario o contraseña incorrectos en `DATABASE_URL` (si la contraseña tiene símbolos, cópiala tal cual de Enzonic) |
| `ETIMEDOUT` / `ECONNREFUSED` | La base está dormida (reintenta en 30 s) o tu plan no permite conexiones externas |
| `Table '...' doesn't exist` | No se importó `ecopuntos_nube.sql` en la base correcta |
| Error de certificado / SSL | Revisa que la URL termine en `?ssl-mode=REQUIRED` |
| Página de carga muy lenta la 1ª vez | Normal: Render gratis tarda ~1 min en despertar |
