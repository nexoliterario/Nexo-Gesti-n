# Nexo Gestión

Sistema interno de gestión para **Nexo Editorial** (PC y Móvil / PWA):
- Catálogo maestro con los **53 títulos** importados de Google Sheets (`TIPO`: `NEXO` / `SOLO DISTRIBUCION`).
- Escáner **ISBN** en modo ráfaga (cámara móvil) + soporte para lector láser USB en PC.
- **Posesión por ubicación** (`Depósito Nexo` + cada librería).
- Carrito de pedidos/consignación con cálculo automático:
  - **Librería (Consignación):** `30% Librería / 20% Nexo / 50% Autor`
  - **Tienda online (`nexoliterario.store`):** `0% Librería / 50% Nexo / 50% Autor`
- **Rendición a autores** unificada (sumando el 50% de ambos canales).
- **Remito en PDF** listo para imprimir o compartir.
- **Login con Google + lista blanca (`admin` / `operador`)** y panel de administración.
- Conectores preparados en `supabase/functions/` para **Google Sheets** y **SitioSimple (API + Webhook)**.

## Desarrollo local
```bash
npm install
npm run dev
```

## Conexión en producción (Paso a paso)
1. **Supabase:** crear proyecto nuevo y ejecutar [`supabase/schema.sql`](supabase/schema.sql) en el *SQL Editor*. Insertar tu correo de Google como `admin` en `authorized_users`.
2. **Google OAuth:** habilitar el proveedor *Google* en *Supabase > Authentication > Providers*.
3. **Variables de entorno:** copiar `.env.example` a `.env` con `VITE_SUPABASE_URL` y `VITE_SUPABASE_ANON_KEY`.
4. **Google Sheets (Service Account):** crear una Service Account en Google Cloud Console, compartir tu hoja (`1Orc3skDbKwzCQQztMnJK91lywS5SR8fjzkF5iETpHbs`) como *Editor* con el correo de la Service Account, y cargar los secretos en Supabase para `sync-sheets`.
5. **SitioSimple (`nexoliterario.store`):**
   - Generar un **API Token** en *Mi cuenta > Mi Perfil > API Tokens* y guardarlo como `SITIOSIMPLE_API_TOKEN` en Supabase Secrets.
   - Cargar el **ISBN** de cada libro en el campo **Código SKU** de cada producto en SitioSimple.
   - Crear un **Webhook** en *Herramientas > Webhooks* apuntando a la URL pública de `sitiosimple-webhook`.
