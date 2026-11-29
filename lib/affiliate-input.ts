import {z} from 'zod';
export const affiliateCodePattern=/^[A-Z0-9][A-Z0-9-]{2,31}$/;
export function isAffiliateCode(code:string){return affiliateCodePattern.test(code)&&!code.startsWith('SLAB-');}
const amount=z.number().int().min(1).max(100000);
const code=z.string().trim().toUpperCase().refine(isAffiliateCode,'Use 3–32 letters, numbers or hyphens. SLAB- is reserved for members.');
const partner={name:z.string().trim().min(1).max(100),email:z.union([z.email(),z.literal('')]),commissionCents:amount};
export const affiliateMutation=z.discriminatedUnion('action',[
 z.object({action:z.literal('create'),...partner,code,label:z.string().trim().max(100)}),
 z.object({action:z.literal('edit'),id:z.uuid(),...partner}),
 z.object({action:z.literal('code'),id:z.uuid(),code,label:z.string().trim().max(100)}),
 z.object({action:z.literal('toggle'),code,active:z.boolean()}),
 z.object({action:z.literal('payment'),id:z.uuid(),requestId:z.uuid(),amountCents:amount,reference:z.string().trim().min(1).max(200),paidOn:z.iso.date().refine(s=>s<=new Date().toISOString().slice(0,10),'Payment date cannot be in the future.')}),
]);
export type AffiliateMutation=z.infer<typeof affiliateMutation>;
