-- Datos semilla de Cartagena (idempotente). Polígonos aproximados para demo.
-- IDs fijos para que el frontend pueda usarlos en desarrollo (ver docs/FRONTEND.md).
set local search_path = public, extensions;

insert into zones (name, kind, multiplier, area) values
  ('Bocagrande y Castillogrande', 'PLAYA', 1.25,
   ST_Multi(ST_MakeEnvelope(-75.5620, 10.3830, -75.5440, 10.4060, 4326))),
  ('Caño Juan Angola', 'CANO', 1.55,
   ST_Multi(ST_MakeEnvelope(-75.5380, 10.4250, -75.5240, 10.4450, 4326))),
  ('Centro Histórico y Getsemaní', 'ESTABLECIMIENTO', 1.00,
   ST_Multi(ST_MakeEnvelope(-75.5560, 10.4170, -75.5400, 10.4300, 4326))),
  ('La Boquilla', 'PLAYA', 1.25,
   ST_Multi(ST_MakeEnvelope(-75.5060, 10.4520, -75.4840, 10.4820, 4326)))
on conflict (name) do nothing;

insert into organizations (id, name, nit, price_per_kg_cop, uses_own_fleet) values
  ('0f000000-0000-4000-8000-000000000001', 'Bebidas del Caribe S.A.S. (demo)', '900000001-1', 2000, false)
on conflict (nit) do nothing;

insert into users (id, role, full_name, email, trust_score, verified, available, last_location, organization_id) values
  ('0a000000-0000-4000-8000-000000000001', 'CITIZEN', 'Ana Recicladora (demo)', 'ana@demo.plastesoro.co', 82, true, false, null, null),
  ('0a000000-0000-4000-8000-000000000002', 'CITIZEN', 'Luis Ciudadano (demo)', 'luis@demo.plastesoro.co', 50, false, false, null, null),
  ('0a000000-0000-4000-8000-000000000003', 'DRIVER', 'Carlos Motocarro (demo)', 'carlos@demo.plastesoro.co', 75, true, true,
   ST_SetSRID(ST_MakePoint(-75.5480, 10.4220), 4326)::geography, null),
  ('0a000000-0000-4000-8000-000000000004', 'VALIDATOR_P2', 'Operaria Punto 2 (demo)', 'punto2@demo.plastesoro.co', 90, true, false, null, null),
  ('0a000000-0000-4000-8000-000000000005', 'B2B_ADMIN', 'Admin Bebidas (demo)', 'admin@demo.plastesoro.co', 50, true, false, null,
   (select id from organizations where nit = '900000001-1')),
  ('0a000000-0000-4000-8000-000000000006', 'PLATFORM_ADMIN', 'Operación Plastesoro (demo)', 'ops@demo.plastesoro.co', 50, true, false, null, null)
on conflict (email) do nothing;

with datos(id, code, name, lng, lat) as (
  values
    ('0b000000-0000-4000-8000-000000000001'::uuid, 'CTG-BOC-01', 'Garita Playa Bocagrande', -75.5560, 10.3980),
    ('0b000000-0000-4000-8000-000000000002'::uuid, 'CTG-CAS-01', 'Garita Castillogrande',   -75.5480, 10.3900),
    ('0b000000-0000-4000-8000-000000000003'::uuid, 'CTG-JAN-01', 'Garita Caño Juan Angola', -75.5320, 10.4330),
    ('0b000000-0000-4000-8000-000000000004'::uuid, 'CTG-CEN-01', 'Garita Plaza de la Aduana', -75.5500, 10.4230),
    ('0b000000-0000-4000-8000-000000000005'::uuid, 'CTG-GET-01', 'Garita Getsemaní',        -75.5450, 10.4210),
    ('0b000000-0000-4000-8000-000000000006'::uuid, 'CTG-BOQ-01', 'Garita La Boquilla',      -75.4950, 10.4670)
)
insert into nodes (id, code, name, organization_id, location, zone_id, status, activated_at)
select d.id, d.code, d.name, (select id from organizations where nit = '900000001-1'),
       ST_SetSRID(ST_MakePoint(d.lng, d.lat), 4326)::geography,
       (select z.id from zones z where ST_Covers(z.area, ST_SetSRID(ST_MakePoint(d.lng, d.lat), 4326)) limit 1),
       'ACTIVE', now()
  from datos d
on conflict (code) do nothing;

insert into node_blocks (node_id, level, polymer, capacity_g)
select n.id, b.level, b.polymer, 20000
  from nodes n
  cross join (values (1, 'PET'), (2, 'HDPE'), (3, 'PP'), (4, null)) as b(level, polymer)
 where n.code like 'CTG-%'
   -- Los nodos del Centro tienen 3 bloques; el resto, 4.
   and (b.level <= 3 or n.code not in ('CTG-CEN-01', 'CTG-GET-01'))
on conflict (node_id, level) do nothing;

insert into billing_charges (organization_id, node_id, kind, amount_cop)
select n.organization_id, n.id, 'SETUP', n.setup_fee_cop
  from nodes n where n.code like 'CTG-%' and n.status = 'ACTIVE'
on conflict do nothing;

-- ───────────── Puntos de canje y comercios aliados (recibos impresos) ─────────────
-- Nombres ficticios de demo: no son negocios reales.

insert into redemption_points (id, name, address, location, hours) values
  ('0d000000-0000-4000-8000-000000000001', 'Punto de canje Bocagrande', 'Carrera 2 con calle 8, Bocagrande',
   ST_SetSRID(ST_MakePoint(-75.5535, 10.3995), 4326)::geography, 'Lunes a domingo, 8:00 a 19:00'),
  ('0d000000-0000-4000-8000-000000000002', 'Punto de canje Centro', 'Plaza de la Aduana, Centro Histórico',
   ST_SetSRID(ST_MakePoint(-75.5508, 10.4222), 4326)::geography, 'Lunes a sábado, 8:00 a 18:00'),
  ('0d000000-0000-4000-8000-000000000003', 'Punto de canje Getsemaní', 'Calle del Arsenal, Getsemaní',
   ST_SetSRID(ST_MakePoint(-75.5462, 10.4196), 4326)::geography, 'Lunes a sábado, 9:00 a 18:00'),
  ('0d000000-0000-4000-8000-000000000004', 'Punto de canje Manga', 'Avenida Miramar, Manga',
   ST_SetSRID(ST_MakePoint(-75.5345, 10.4110), 4326)::geography, 'Lunes a viernes, 8:00 a 17:00'),
  ('0d000000-0000-4000-8000-000000000005', 'Punto de canje Juan Angola', 'Junto al caño Juan Angola, Torices',
   ST_SetSRID(ST_MakePoint(-75.5335, 10.4318), 4326)::geography, 'Lunes a sábado, 8:00 a 16:00'),
  ('0d000000-0000-4000-8000-000000000006', 'Punto de canje La Boquilla', 'Entrada al pueblo, La Boquilla',
   ST_SetSRID(ST_MakePoint(-75.4968, 10.4655), 4326)::geography, 'Martes a domingo, 8:00 a 17:00')
on conflict (id) do nothing;

insert into merchants (id, name, kind, address, location, offer) values
  ('0e000000-0000-4000-8000-000000000001', 'Fritos de la Esquina (demo)', 'RESTAURANTE', 'Getsemaní',
   ST_SetSRID(ST_MakePoint(-75.5455, 10.4205), 4326)::geography, 'Arepa de huevo y jugo natural'),
  ('0e000000-0000-4000-8000-000000000002', 'Pescadería El Muelle (demo)', 'RESTAURANTE', 'La Boquilla',
   ST_SetSRID(ST_MakePoint(-75.4960, 10.4662), 4326)::geography, 'Almuerzo de pescado con patacón'),
  ('0e000000-0000-4000-8000-000000000003', 'Café La Muralla (demo)', 'CAFE', 'Centro Histórico',
   ST_SetSRID(ST_MakePoint(-75.5515, 10.4240), 4326)::geography, 'Café y pan de bono'),
  ('0e000000-0000-4000-8000-000000000004', 'Corrientazo Bocagrande (demo)', 'RESTAURANTE', 'Bocagrande',
   ST_SetSRID(ST_MakePoint(-75.5545, 10.3985), 4326)::geography, 'Menú del día'),
  ('0e000000-0000-4000-8000-000000000005', 'Tienda Doña Rosa (demo)', 'TIENDA', 'Torices',
   ST_SetSRID(ST_MakePoint(-75.5340, 10.4300), 4326)::geography, 'Mercado básico')
on conflict (id) do nothing;

insert into users (id, role, full_name, email, trust_score, verified, available, redemption_point_id, merchant_id) values
  ('0a000000-0000-4000-8000-000000000007', 'REDEMPTION_CASHIER', 'Cajera Punto Centro (demo)', 'canje@demo.plastesoro.co', 90, true, false,
   '0d000000-0000-4000-8000-000000000002', null),
  ('0a000000-0000-4000-8000-000000000008', 'MERCHANT', 'Fritos de la Esquina (demo)', 'aliado@demo.plastesoro.co', 90, true, false,
   null, '0e000000-0000-4000-8000-000000000001')
on conflict (email) do nothing;
