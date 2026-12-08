"use server";

import { z } from "zod";
import { merchant } from "./_run";
import { addDomain, verifyDomain, setPrimaryDomain, removeDomain } from "@/server/services/domain.service";
import { inviteStaff, revokeInvitation, changeMemberRole, removeMember } from "@/server/services/staff.service";
import { requestPlanChange, cancelPlanChangeRequest } from "@/server/services/subscription.service";
import { openTicket, replyTicketMerchant } from "@/server/services/platform.service";
import { STORE_ROLES, type StoreRole } from "@/config/permissions";

const id = z.string().regex(/^[a-f0-9]{24}$/);
const role = z.enum(STORE_ROLES);

/* Domains */
export async function addDomainAction(storeId: string, hostname: string) {
  return merchant(storeId, "domains.manage", (ctx) => addDomain(ctx, String(hostname ?? "").slice(0, 253)));
}
export async function verifyDomainAction(storeId: string, domainId: string) {
  return merchant(storeId, "domains.manage", (ctx) => verifyDomain(ctx, id.parse(domainId)));
}
export async function setPrimaryDomainAction(storeId: string, domainId: string) {
  return merchant(storeId, "domains.manage", (ctx) => setPrimaryDomain(ctx, id.parse(domainId)));
}
export async function removeDomainAction(storeId: string, domainId: string) {
  return merchant(storeId, "domains.manage", (ctx) => removeDomain(ctx, id.parse(domainId)));
}

/* Staff */
export async function inviteStaffAction(storeId: string, input: unknown) {
  return merchant(storeId, "staff.manage", (ctx) => inviteStaff(ctx, input));
}
export async function revokeInvitationAction(storeId: string, invitationId: string) {
  return merchant(storeId, "staff.manage", (ctx) => revokeInvitation(ctx, id.parse(invitationId)));
}
export async function changeMemberRoleAction(storeId: string, userId: string, newRole: string) {
  return merchant(storeId, "staff.manage", (ctx) => changeMemberRole(ctx, id.parse(userId), role.parse(newRole) as StoreRole));
}
export async function removeMemberAction(storeId: string, userId: string) {
  return merchant(storeId, "staff.manage", (ctx) => removeMember(ctx, id.parse(userId)));
}

/* Billing */
export async function requestPlanChangeAction(storeId: string, planCode: string, note: string) {
  return merchant(storeId, "subscription.manage", (ctx) => requestPlanChange(ctx, z.string().max(40).parse(planCode), String(note ?? "")));
}
export async function cancelPlanChangeAction(storeId: string) {
  return merchant(storeId, "subscription.manage", (ctx) => cancelPlanChangeRequest(ctx));
}

/* Support */
export async function openTicketAction(storeId: string, input: unknown) {
  return merchant(storeId, "store.view", (ctx) => openTicket(ctx, input));
}
export async function replyTicketAction(storeId: string, ticketId: string, body: string) {
  return merchant(storeId, "store.view", (ctx) => replyTicketMerchant(ctx, id.parse(ticketId), String(body ?? "")));
}
