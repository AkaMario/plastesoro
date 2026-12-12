var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
import { Injectable } from '@nestjs/common';
import { BLOCK_FILL_PICKUP_THRESHOLD, ZONE_MULTIPLIERS } from '@plastesoro/contracts';
import { DbService } from '../common/db.service.js';
let GeoService = class GeoService {
    constructor(db) {
        this.db = db;
    }
    /** Crea una zona con un polígono GeoJSON (Polygon o MultiPolygon, EPSG:4326). */
    createZone(b) {
        return this.db.one(`insert into zones (name, kind, multiplier, area)
       values ($1, $2, $3, ST_Multi(ST_SetSRID(ST_GeomFromGeoJSON($4), 4326)))
       returning id, name, kind, multiplier, ST_AsGeoJSON(area)::json as area`, [b.name, b.kind, b.multiplier ?? ZONE_MULTIPLIERS[b.kind], JSON.stringify(b.area)]);
    }
    zones() {
        return this.db.query(`select id, name, kind, multiplier, ST_AsGeoJSON(area)::json as area from zones order by name`);
    }
    /** Nodos activos cercanos con disponibilidad (bloques abiertos) y multiplicador de su zona. */
    nearby(lat, lng, radiusM, limit) {
        return this.db.query(`with p as (select ST_SetSRID(ST_MakePoint($2, $1), 4326)::geography as g)
       select n.id, n.code, n.name, ST_Y(n.location::geometry) as lat, ST_X(n.location::geometry) as lng,
              round(ST_Distance(n.location, p.g))::int as distance_m,
              z.name as zone_name, z.kind as zone_kind, coalesce(z.multiplier, 1.0) as multiplier,
              count(b.id) filter (where not b.locked and b.fill_ratio < $5)::int as open_blocks,
              count(b.id)::int as total_blocks,
              coalesce(json_agg(json_build_object('level', b.level, 'polymer', b.polymer, 'fillRatio', b.fill_ratio, 'locked', b.locked)
                       order by b.level) filter (where b.id is not null), '[]') as blocks
         from nodes n cross join p
         left join zones z on z.id = n.zone_id
         left join node_blocks b on b.node_id = n.id
        where n.status = 'ACTIVE' and ST_DWithin(n.location, p.g, $3)
        group by n.id, z.id, p.g
        order by distance_m
        limit $4`, [lat, lng, radiusM, limit, BLOCK_FILL_PICKUP_THRESHOLD]).then((rows) => rows.map((r) => ({ ...r, available: r.open_blocks > 0 })));
    }
    /** Mapa de calor: kg depositados por celda de grilla (grados). */
    heatmap(cellDeg, days) {
        return this.db.query(`select (floor(ST_Y(n.location::geometry) / $1) * $1 + $1 / 2)::float8 as lat,
              (floor(ST_X(n.location::geometry) / $1) * $1 + $1 / 2)::float8 as lng,
              count(d.id)::int as deposits, (coalesce(sum(d.weight_g), 0) / 1000.0)::float8 as kg
         from deposits d join nodes n on n.id = d.node_id
        where d.accepted and d.captured_at > now() - make_interval(days => $2)
        group by 1, 2 order by kg desc`, [cellDeg, days]);
    }
    /** Desempeño por zona en la ventana de días. */
    zonePerformance(days) {
        return this.db.query(`select z.id, z.name, z.kind, z.multiplier,
              count(distinct n.id)::int as nodes,
              count(d.id)::int as deposits,
              (coalesce(sum(d.weight_g), 0) / 1000.0)::float8 as kg,
              coalesce(sum(d.value_cop), 0)::bigint as value_cop,
              case when count(distinct n.id) > 0 then (coalesce(sum(d.weight_g), 0) / 1000.0 / count(distinct n.id))::float8 else 0 end as kg_per_node
         from zones z
         left join nodes n on n.zone_id = z.id and n.status = 'ACTIVE'
         left join deposits d on d.node_id = n.id and d.accepted and d.captured_at > now() - make_interval(days => $1)
        group by z.id order by kg desc`, [days]);
    }
    /** Nodos con baja concurrencia: candidatos a reubicación. */
    lowActivity(days, maxDeposits) {
        return this.db.query(`select n.id, n.code, n.name, n.organization_id, ST_Y(n.location::geometry) as lat, ST_X(n.location::geometry) as lng,
              z.name as zone_name, count(d.id)::int as deposits,
              'Baja concurrencia: considerar reubicación' as recommendation
         from nodes n
         left join zones z on z.id = n.zone_id
         left join deposits d on d.node_id = n.id and d.accepted and d.captured_at > now() - make_interval(days => $1)
        where n.status = 'ACTIVE'
        group by n.id, z.name
       having count(d.id) < $2
        order by deposits, n.code`, [days, maxDeposits]);
    }
};
GeoService = __decorate([
    Injectable(),
    __metadata("design:paramtypes", [DbService])
], GeoService);
export { GeoService };
//# sourceMappingURL=geo.service.js.map