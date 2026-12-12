var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Controller, Get, Param, ParseUUIDPipe, Post, Query } from '@nestjs/common';
import { AccessService } from '../common/access.service.js';
import { Public, Roles } from '../common/roles.js';
import { parse, uuid, z } from '../common/zod.js';
import { StreaksService } from './streaks.service.js';
let StreaksController = class StreaksController {
    constructor(streaks, access) {
        this.streaks = streaks;
        this.access = access;
    }
    milestones() {
        return this.streaks.milestones();
    }
    leaderboard(q) {
        const b = parse(z.object({ limit: z.coerce.number().int().min(1).max(100).default(20), zoneId: uuid.optional() }), q);
        return this.streaks.leaderboard(b.limit, b.zoneId);
    }
    /** Soporte: recalcula la racha desde los depósitos (idempotente). */
    recompute(userId) {
        return this.streaks.recomputeNow(userId);
    }
    async summary(id) {
        await this.access.assertUser(id);
        return this.streaks.summary(id);
    }
    async calendar(id, q) {
        await this.access.assertUser(id);
        return this.streaks.calendar(id, parse(z.object({ days: z.coerce.number().int().min(1).max(366).default(30) }), q).days);
    }
};
__decorate([
    Get('streaks/milestones'),
    Public(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], StreaksController.prototype, "milestones", null);
__decorate([
    Get('streaks/leaderboard'),
    __param(0, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], StreaksController.prototype, "leaderboard", null);
__decorate([
    Post('streaks/recompute/:userId'),
    Roles('PLATFORM_ADMIN'),
    __param(0, Param('userId', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", void 0)
], StreaksController.prototype, "recompute", null);
__decorate([
    Get('users/:id/streak'),
    Roles('CITIZEN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String]),
    __metadata("design:returntype", Promise)
], StreaksController.prototype, "summary", null);
__decorate([
    Get('users/:id/streak/calendar'),
    Roles('CITIZEN'),
    __param(0, Param('id', ParseUUIDPipe)),
    __param(1, Query()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], StreaksController.prototype, "calendar", null);
StreaksController = __decorate([
    Controller(),
    __metadata("design:paramtypes", [StreaksService,
        AccessService])
], StreaksController);
export { StreaksController };
//# sourceMappingURL=streaks.controller.js.map