# Cobranza Pro

Sistema web de cobranza diaria listo para operar en modo local hoy mismo.

## Incluye
- Login por roles demo: admin / cobrador
- Registro de clientes con domicilio, ruta, lugar de cobro, referencias, foto y Google Maps
- Creación de préstamos diarios con interés y cronograma
- Registro de pagos
- Comprobante PDF con jsPDF
- Exportación CSV de clientes y pagos
- Persistencia local con localStorage

## Credenciales demo
- Admin: `admin@demo.com` / `123456`
- Cobrador: `cobrador@demo.com` / `123456`

## Cómo usarlo hoy mismo
1. Instala Node.js 18 o superior.
2. Entra a la carpeta del proyecto.
3. Ejecuta:

```bash
npm install
npm run dev
```

4. Abre la URL local que te muestra Vite.

## Cómo publicarlo online
### Opción simple
- Sube la carpeta a GitHub.
- Importa el repositorio en Vercel.
- Pulsa deploy.

### Opción con Firebase real
Esta versión ya está lista para la interfaz. Si quieres base de datos real:
- reemplaza la capa localStorage por Firebase Auth + Firestore + Storage
- publica en Vercel

## Notas
- Los datos se guardan en el navegador del dispositivo mientras uses esta versión local.
- Para una operación multiusuario real, necesitas backend o Firebase.
