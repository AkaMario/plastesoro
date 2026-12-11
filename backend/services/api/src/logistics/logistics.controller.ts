import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { Roles } from '../common/roles.js';
import { lat, lng, parse, uuid, z } from '../common/zod.js';
import { LogisticsService } from './logistics.service.js';

@Controller()
export class LogisticsController {
  constructor(private readonly logistics: LogisticsService) {}

  @Post('logistics/dispatch')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  dispatch(@Body() body: unknown) {
    const b = parse(z.object({ lotId: uuid.optional() }), body);
    return b.lotId ? this.logistics.dispatchLot(b.lotId) : this.logistics.dispatchPending();
  }

  @Get('pickup-orders')
  list(@Query() q: unknown) {
    return this.logistics.listOrders(
      parse(z.object({ status: z.enum(['PENDING', 'ASSIGNED', 'IN_PROGRESS', 'DELIVERED', 'CANCELLED']).optional(), driverId: uuid.optional() }), q),
    );
  }

  @Get('pickup-orders/:id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.logistics.getOrder(id);
  }

  @Post('pickup-orders/:id/accept')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  accept(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.logistics.accept(id, parse(z.object({ driverId: uuid }), body).driverId);
  }

  @Post('pickup-orders/:id/rear-door-token')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  rearDoor(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.logistics.rearDoorToken(id, parse(z.object({ driverId: uuid, nodeId: uuid, lat, lng }), body));
  }

  @Post('pickup-orders/:id/deliver')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  deliver(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.logistics.deliver(id, parse(z.object({ driverId: uuid }), body).driverId);
  }

  @Post('pickup-orders/:id/cancel')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  cancel(@Param('id', ParseUUIDPipe) id: string) {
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
    return this.logistics.createVehicle(b);
  }

  @Get('fleet-vehicles')
  listVehicles(@Query() q: unknown) {
    return this.logistics.listVehicles(parse(z.object({ organizationId: uuid.optional() }), q).organizationId);
  }

  @Patch('fleet-vehicles/:id')
  @Roles('B2B_ADMIN', 'FLEET_OPERATOR')
  updateVehicle(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ active: z.boolean().optional(), driverUserId: uuid.nullable().optional(), capacityKg: z.number().int().positive().optional() }), body);
    return this.logistics.updateVehicle(id, b);
  }
}
