import {annualMembership} from './membership-plan';
import {z} from 'zod';
export const affiliateCodePattern=/^[A-Z0-9][A-Z0-9-]{2,31}$/;
export function isAffiliateCode(code:string){return affiliateCodePattern.test(code)&&!code.startsWith('SLAB-')&&code!=='SLAB10';}
const amount=z.number().int().min(1).max(100000);
const code=z.string().trim().toUpperCase().refine(isAffiliateCode,'Use 3–32 letters, numbers or hyphens. SLAB- and SLAB10 are reserved for Slab Supply.');
const partner={name:z.string().trim().min(1).max(100),email:z.union([z.email(),z.literal('')]),commissionCents:z.number().int().min(0).max(100000)};
const discount={discountCents:z.number().int().min(0).max(14850).default(0).refine(n=>n<=annualMembership.amountCents-50,'The discount must leave at least $0.50 payable for membership.')};
export const affiliateMutation=z.discriminatedUnion('action',[
 z.object({action:z.literal('create'),...partner,...discount,code,label:z.string().trim().max(100)}),
 z.object({action:z.literal('edit'),id:z.uuid(),...partner}),
 z.object({action:z.literal('code'),id:z.uuid(),...discount,code,label:z.string().trim().max(100)}),
 z.object({action:z.literal('offer'),code,...discount,label:z.string().trim().max(100)}),
 z.object({action:z.literal('toggle'),code,active:z.boolean()}),
 z.object({action:z.literal('payment'),id:z.uuid(),requestId:z.uuid(),amountCents:amount,reference:z.string().trim().min(1).max(200),paidOn:z.iso.date().refine(s=>s<=new Date().toISOString().slice(0,10),'Payment date cannot be in the future.')}),
]);
export type AffiliateMutation=z.infer<typeof affiliateMutation>;
