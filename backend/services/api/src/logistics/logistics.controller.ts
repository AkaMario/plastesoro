import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { Roles } from '../common/roles.js';
import { lat, lng, parse, uuid, z } from '../common/zod.js';
import { LogisticsService } from './logistics.service.js';

@Controller()
export class LogisticsController {
  constructor(
    private readonly logistics: LogisticsService,
    private readonly access: AccessService,
  ) {}

  /** Despacho manual. Sin lotId despacha todo lo pendiente: solo PLATFORM_ADMIN. */
  @Post('logistics/dispatch')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  async dispatch(@Body() body: unknown) {
    const b = parse(z.object({ lotId: uuid.optional() }), body);
    if (b.lotId) {
      await this.access.assertLot(b.lotId);
      return this.logistics.dispatchLot(b.lotId);
    }
    this.access.requireAdmin();
    return this.logistics.dispatchPending();
  }

  @Get('pickup-orders')
  @Roles('DRIVER', 'FLEET_OPERATOR', 'B2B_ADMIN')
  list(@Query() q: unknown) {
    const f = parse(z.object({ status: z.enum(['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'DELIVERED', 'CANCELLED']).optional(), driverId: uuid.optional() }), q);
    const driverScope = this.access.isRole('DRIVER') ? this.access.actorUserId() : null;
    return this.logistics.listOrders({ ...f, driverScope, orgScope: this.access.orgScope() });
  }

  @Get('pickup-orders/:id')
  @Roles('DRIVER', 'FLEET_OPERATOR', 'B2B_ADMIN')
  async get(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertOrder(id);
    return this.logistics.getOrder(id);
  }

  @Post('pickup-orders/:id/accept')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  async accept(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const driverId = this.access.acting(parse(z.object({ driverId: uuid.optional() }), body).driverId, 'driverId');
    await this.access.assertOrder(id);
    return this.logistics.accept(id, driverId);
  }

  @Post('pickup-orders/:id/rear-door-token')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  rearDoor(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ driverId: uuid.optional(), nodeId: uuid, lat, lng }), body);
    return this.logistics.rearDoorToken(id, { ...b, driverId: this.access.acting(b.driverId, 'driverId') });
  }

  @Post('pickup-orders/:id/deliver')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  deliver(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.logistics.deliver(id, this.access.acting(parse(z.object({ driverId: uuid.optional() }), body ?? {}).driverId, 'driverId'));
  }

  @Post('pickup-orders/:id/cancel')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  async cancel(@Param('id', ParseUUIDPipe) id: string) {
    await this.access.assertOrder(id);
    return this.logistics.cancel(id);
  }

  @Post('fleet-vehicles')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  createVehicle(@Body() body: unknown) {
    const b = parse(
      z.object({
        organizationId: uuid,
        plate: z.string().min(3).max(12),
        kind: z.enum(['MOTOCARRO', 'FURGON', 'CAMION', 'LANCHA', 'BICICLETA']).optional(),
        capacityKg: z.number().int().positive().optional(),
        driverUserId: uuid.optional(),
      }),
      body,
    );
    this.access.assertOrg(b.organizationId);
    return this.logistics.createVehicle(b);
  }

  @Get('fleet-vehicles')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  listVehicles(@Query() q: unknown) {
    return this.logistics.listVehicles(this.access.orgScope() ?? parse(z.object({ organizationId: uuid.optional() }), q).organizationId);
  }

  @Patch('fleet-vehicles/:id')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  async updateVehicle(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    this.access.assertOrg((await this.logistics.vehicle(id)).organization_id);
    const b = parse(z.object({ active: z.boolean().optional(), driverUserId: uuid.nullable().optional(), capacityKg: z.number().int().positive().optional() }), body);
    return this.logistics.updateVehicle(id, b);
  }
}
