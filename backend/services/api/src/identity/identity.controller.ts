import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ROLES } from '@plastesoro/contracts';
import { Roles } from '../common/roles.js';
import { lat, lng, parse, uuid, z } from '../common/zod.js';
import { IdentityService } from './identity.service.js';

const orgSchema = z.object({
  name: z.string().min(2).max(200),
  nit: z.string().max(40).optional(),
  pricePerKgCop: z.number().int().min(0).optional(),
  usesOwnFleet: z.boolean().optional(),
});
const userSchema = z.object({
  role: z.enum(ROLES),
  fullName: z.string().min(2).max(200),
  email: z.email().optional(),
  phone: z.string().max(40).optional(),
  organizationId: uuid.optional(),
  trustScore: z.number().int().min(0).max(100).optional(),
  verified: z.boolean().optional(),
  available: z.boolean().optional(),
  lat: lat.optional(),
  lng: lng.optional(),
});

@Controller()
export class IdentityController {
  constructor(private readonly identity: IdentityService) {}

  @Post('organizations')
  @Roles('B2B_ADMIN')
  createOrg(@Body() body: unknown) {
    return this.identity.createOrg(parse(orgSchema, body));
  }

  @Get('organizations')
  listOrgs() {
    return this.identity.listOrgs();
  }

  @Get('organizations/:id')
  getOrg(@Param('id', ParseUUIDPipe) id: string) {
    return this.identity.getOrg(id);
  }

  @Patch('organizations/:id')
  @Roles('B2B_ADMIN')
  updateOrg(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.identity.updateOrg(id, parse(orgSchema.partial(), body));
  }

  @Post('users')
  createUser(@Body() body: unknown) {
    return this.identity.createUser(parse(userSchema, body));
  }

  @Get('users')
  listUsers(@Query() q: unknown) {
    return this.identity.listUsers(parse(z.object({ role: z.enum(ROLES).optional(), organizationId: uuid.optional() }), q));
  }

  @Get('users/:id')
  getUser(@Param('id', ParseUUIDPipe) id: string) {
    return this.identity.getUser(id);
  }

  @Patch('users/:id')
  updateUser(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.identity.updateUser(id, parse(userSchema.omit({ lat: true, lng: true, available: true }).partial(), body));
  }

  @Patch('users/:id/location')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  location(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    const b = parse(z.object({ lat, lng }), body);
    return this.identity.setLocation(id, b.lat, b.lng);
  }

  @Patch('users/:id/availability')
  @Roles('DRIVER', 'FLEET_OPERATOR')
  availability(@Param('id', ParseUUIDPipe) id: string, @Body() body: unknown) {
    return this.identity.setAvailability(id, parse(z.object({ available: z.boolean() }), body).available);
  }
}
