# Pagos a usuarios (retiros / payouts)

Estado: **solo pagos simulados**. No sale dinero real. El interruptor `PAYOUTS_LIVE_ENABLED` está
en `false` y el código se niega a arrancar si detecta una URL o una llave de producción de la
pasarela con el interruptor apagado.

## 1. Cómo funciona un retiro

```
REQUESTED ──► PROCESSING ──► PAID
    │              └───────► FAILED  (el saldo vuelve al usuario)
    └──► CANCELLED (solo antes de enviarse a la pasarela)
```

| Paso | Ledger (partida doble, append-only) |
| --- | --- |
| Solicitud (`POST /users/:id/payouts`) | `PAYOUT`: usuario `ADELANTO`/`DISPONIBLE` − monto → plataforma `PAGOS_EN_TRANSITO` + monto |
| Pagado (webhook `PAID`) | `PAYOUT_SETTLED`: `PAGOS_EN_TRANSITO` − monto → `PAGOS_SALIENTES` + monto |
| Falló o se canceló | `PAYOUT_REVERSAL`: `PAGOS_EN_TRANSITO` − monto → las mismas cuentas del usuario de donde salió |

Reglas:

- **KYC aprobado.** El usuario envía su documento (`POST /users/:id/verifications`) y un
  `PLATFORM_ADMIN` lo aprueba. Por la Ley 1581 de 2012, del número de documento solo se guarda
  `HMAC-SHA256(KYC_HASH_SALT, tipo:número)` y los últimos 4 caracteres. La foto va a un bucket
  **privado** de Supabase Storage. Un mismo documento no puede verificar dos cuentas.
- **El titular del medio de pago es la persona verificada.** Al registrar Nequi, Daviplata o una
  cuenta bancaria, el documento del titular debe coincidir con el hash del KYC aprobado.
- **Destino cifrado.** La pasarela necesita el número de cuenta o celular y el documento del
  titular para dispersar, así que se guardan cifrados con AES-256-GCM (`PAYOUT_DATA_KEY`). La API
  solo devuelve `••••1234`.
- **Mínimo** `PAYOUT_MIN_COP` (10.000 COP por defecto): la tarifa de la pasarela por pago hace
  inviables los retiros pequeños. Hoy Plastesoro asume la tarifa (no se descuenta al usuario).
- **Idempotencia** en tres niveles: `idempotencyKey` de la solicitud, `idempotency-key` ante la
  pasarela (= id del retiro, así los reintentos no pagan dos veces) y `payout_webhook_events`
  (un webhook repetido responde `duplicate: true` y no cambia nada).
- **Cola con reintentos.** El envío es el trabajo `payout-submit` de BullMQ (5 intentos con
  espera exponencial). Sin Redis corre en línea; un retiro atascado se reenvía con
  `POST /payouts/:id/retry`.
- **La base de datos también impone la máquina de estados** (trigger en `payout_requests`).

## 2. Proveedores

| `PAYOUT_PROVIDER` | Para qué | Red |
| --- | --- | --- |
| `SANDBOX` (por defecto) | Desarrollo, pruebas y el frontend. Deja el retiro en `PROCESSING` hasta el webhook. Un destino que termina en `0000` falla. Con `PAYOUT_SANDBOX_AUTO_COMPLETE=true` se paga al instante. | No |
| `WOMPI` | Wompi · Pagos a Terceros en su **sandbox oficial** (`https://api.sandbox.payouts.wompi.co/v2`). | Sí |

Para probar sin pasarela, el frontend o QA pueden cerrar un retiro SANDBOX con
`POST /payouts/:id/sandbox/complete { "outcome": "PAID" | "FAILED" }`. Pasa por el mismo camino que
el webhook firmado. Está bloqueado en producción con auth activa.

Webhook SANDBOX: `POST /payouts/webhook/sandbox` con
`x-sandbox-signature = hex(HMAC-SHA256(PAYOUT_SANDBOX_WEBHOOK_SECRET, cuerpo))` y cuerpo
`{ "eventId", "reference": "<id del retiro>", "status": "PAID" | "FAILED", "reason"? }`.

## 3. Pasarela recomendada: Wompi (Bancolombia)

Por qué:

- **API de dispersión a terceros** con JSON o archivo, a cuentas bancarias y a llaves **Bre-B**.
  v2 es la versión recomendada y exige `idempotency-key`.
- **Sandbox oficial** con los mismos endpoints, saldo de prueba (`POST /accounts/balance-recharge`)
  y estado simulable por transacción (`transactionStatus: APPROVED | FAILED`).
- **Webhooks firmados**: `X-Event-Checksum = SHA256(valores de signature.properties + timestamp + secreto de eventos)`,
  con hasta 3 reintentos si no respondemos 2xx.
- **Tarifa reportada** (fuente secundaria, no la tabla oficial): 1.849 COP + 0,4 % + IVA por pago.
  Confírmala con Wompi.

Lo que el adaptador ya hace (`backend/services/api/src/payouts/providers.ts`):

- Llama a `POST /payouts` con `x-api-key`, `user-principal-id` e `idempotency-key`. Los montos van
  en centavos. `reference` es el id del retiro.
- Bre-B usa `key`. Las cuentas bancarias usan `legalIdType`, `legalId`, `bankId`, `accountType` y
  `accountNumber`.
- **Nequi y Daviplata** se envían como cuenta de ahorros: el número es el celular y el `bankId`
  sale de `GET /banks` (`WOMPI_PAYOUTS_BANK_ID_NEQUI` / `_DAVIPLATA`). **Sin confirmar en la
  documentación de Wompi.** Hay que verificarlo en su sandbox. Si no funciona, se usa Bre-B (la
  llave de Nequi o Daviplata).
- Verifica el checksum de `transaction.updated` / `payout.updated` en tiempo constante:
  `APPROVED` cierra el retiro como `PAID`; `FAILED`, `CANCELLED` y `REJECTED` lo cierran como
  `FAILED` con reversa.
- **Bloquea el dinero real.** Falla al arrancar si `WOMPI_PAYOUTS_ENV=production`, si la URL no es
  la de sandbox o si las llaves empiezan por `prod_`, salvo que `PAYOUTS_LIVE_ENABLED=true` (hoy
  no se usa).

### Limitación importante: el sandbox de Wompi no es libre

Según su documentación, **las llaves de Pagos a Terceros, también las de sandbox, solo aparecen
después de activar el producto**:

> “Until you have the Third-Party Payments product active, the option to view the keys will not be shown.”
> Las llaves de sandbox “are obtained in the same way as production keys”.

La activación la hace el **representante legal** desde el dashboard (*Payouts → Request
Activation*). Pide verificar su identidad con el documento por ambas caras y un video biométrico.
La documentación no menciona contrato, NIT, montos mínimos ni plazos; eso hay que preguntárselo a
Wompi. No encontré una pasarela colombiana con API de dispersión y sandbox abierto sin registro
de comercio. Por eso el proveedor por defecto es el **SANDBOX interno**: cubre todo el flujo
(ledger, webhooks firmados, idempotencia, fallas y reversas) sin depender de terceros. Cuando
Wompi active la cuenta, basta cambiar las variables.

Alternativa evaluada: OnePay (pagos a Nequi, Daviplata y bancos). No revisé su API de sandbox.

### Pasos para Mario (sandbox de Wompi)

1. Crear la cuenta de comercio en Wompi con la empresa y, como representante legal, solicitar la
   activación de **Pagos a Terceros** (*Payouts → Request Activation*), opción **Wompi Account**.
2. Cuando esté activa: *Desarrollo → Desarrolladores → Pagos a Terceros*, en **modo sandbox**.
   Configurar 2FA y copiar la **API Key** y el **Principal User ID**.
3. En la misma pantalla:
   - configurar la URL de eventos: `https://<api en Render>/payouts/webhook/wompi`;
   - copiar el **secreto de eventos** de sandbox.
4. Obtener `accountId` (`GET /accounts`) y los UUID de Nequi y Daviplata (`GET /banks`) en sandbox.
5. Recargar saldo de prueba: `POST /accounts/balance-recharge`.
6. Pegar en Render (grupo `plastesoro-backend`) o en `backend/services/api/.env`:

   ```
   PAYOUT_PROVIDER=WOMPI
   WOMPI_PAYOUTS_ENV=sandbox
   WOMPI_PAYOUTS_API_KEY=...
   WOMPI_PAYOUTS_PRINCIPAL_USER_ID=...
   WOMPI_PAYOUTS_ACCOUNT_ID=...
   WOMPI_PAYOUTS_EVENTS_SECRET=...
   WOMPI_PAYOUTS_BANK_ID_NEQUI=...
   WOMPI_PAYOUTS_BANK_ID_DAVIPLATA=...
   PAYOUTS_LIVE_ENABLED=false
   ```

7. Revisar `GET /health`: debe mostrar `"payouts": { "provider": "WOMPI", "live": false }`.

Antes de pasar a dinero real (fuera de este alcance) hacen falta:

- el contrato y las tarifas con Wompi;
- una política de datos personales y la autorización de tratamiento (Ley 1581);
- la conciliación diaria contra el reporte de Wompi;
- la revisión legal de la custodia de saldos;
- activar `AUTH_ENABLED=true`.

## 4. Fuentes

- Wompi · Pagos a Terceros, introducción: https://docs.wompi.co/en/docs/colombia/introduccion-pagos-a-terceros/
- Ambientes y llaves: https://docs.wompi.co/en/docs/colombia/ambientes-y-llaves-pagos-a-terceros/
- Activación: https://docs.wompi.co/en/docs/colombia/activacion-pagos-a-terceros/
- Sandbox: https://docs.wompi.co/en/docs/colombia/sandbox-pagos-a-terceros/
- Versiones de la API: https://docs.wompi.co/docs/colombia/versiones-api-pagos-a-terceros/
- Crear un lote: https://docs.wompi.co/en/docs/colombia/crea-tu-primer-lote/
- Eventos y checksum: https://docs.wompi.co/en/docs/colombia/eventos-pagos-a-terceros/
- Guía Bre-B: https://docs.wompi.co/en/docs/colombia/guia-integracion-breb/
- Producto: https://wompi.com/es/co/soluciones/payouts.html
- Tarifa reportada: https://paymentreview.com/reviews/wompi/
- Comparativo OnePay vs Wompi: https://www.onepay.la/comparar/onepay-vs-wompi
