import assert from 'node:assert/strict';
import { requestAdminPasswordReset, completeAdminPasswordReset } from '../src/services/admin/auth';
import { processNotificationDeliveryBatch } from '../src/services/notifications/delivery';
import type { PrismaClient } from '../src/generated/prisma/client';
async function main(){
const now=new Date();
let active=true; let queued: Record<string, unknown>|undefined; let created=0; let used=false;let changed=0;let revoked=0;
const db={
adminUser:{findUnique:async()=>active?{id:'test-admin',email:'services.rvgroup@gmail.com',status:'ACTIVE'}:null,update:async()=>{changed++}},
adminAuditLog:{create:async()=>({})},
notificationEvent:{upsert:async(args:{create:Record<string,unknown>})=>{queued=args.create;return {}}},
adminActionToken:{create:async()=>{created++;return {}},findUnique:async()=>({id:'test-reset',adminUserId:'test-admin',purpose:'PASSWORD_RESET',consumedAt:null,expiresAt:new Date(now.getTime()+1800000),adminUser:{id:'test-admin',email:'services.rvgroup@gmail.com',status:'ACTIVE'}}),updateMany:async(args:{where:{id?:string}})=>{if(args.where.id){if(used)return {count:0};used=true;}return {count:1}}},
adminSession:{updateMany:async()=>{revoked++;return {count:1}}},
$transaction:async(fn:(tx:unknown)=>Promise<unknown>)=>fn(db),
} as unknown as PrismaClient;
active=false;const unknown=await requestAdminPasswordReset('missing@example.invalid',null,db,now);assert.equal(created,0);assert.equal(queued,undefined);
active=true;const known=await requestAdminPasswordReset('services.rvgroup@gmail.com',null,db,now);assert.equal(known.genericMessage,unknown.genericMessage);assert.equal(created,1);const event=queued as unknown as Record<string,unknown>;assert.equal(event.isSensitive,true);assert.equal(event.targetEmail,'services.rvgroup@gmail.com');
const payload=event.payloadJson as {resetUrl:string;expiresAt:string};assert.equal(new URL(payload.resetUrl).pathname,'/reset-password');assert.ok(new URL(payload.resetUrl).searchParams.get('token'));assert.equal(Date.parse(payload.expiresAt)-now.getTime(),1800000);
const results=await Promise.all([completeAdminPasswordReset('synthetic-token','SyntheticTestOnly!42',null,db,now),completeAdminPasswordReset('synthetic-token','SyntheticTestOnly!42',null,db,now)]);assert.equal(results.filter(x=>x.ok).length,1);assert.equal(changed,1);assert.equal(revoked,1);
let scrubbed=false;
const expiryDb={emailTemplate:{upsert:async()=>({}),findUnique:async()=>({isEssential:true})},notificationEvent:{findMany:async()=>[{id:'expired-reset'}],updateMany:async()=>({count:1}),findUnique:async()=>({id:'expired-reset',targetEmail:'test@example.invalid',templateKey:'ADMIN_PASSWORD_RESET',payloadJson:{expiresAt:new Date(now.getTime()-1).toISOString()}}),update:async(args:{data:{targetEmail:unknown;payloadJson:{scrubbed:boolean}}})=>{scrubbed=args.data.targetEmail===null&&args.data.payloadJson.scrubbed;return {}}}} as unknown as PrismaClient;
const batch=await processNotificationDeliveryBatch(expiryDb,now);assert.equal(batch.permanentlyFailed,1);assert.equal(batch.sent,0);assert.equal(scrubbed,true);
console.log('PASS: identical public responses; registered recipient; sensitive outbox; 30-minute link; atomic single-use reset; session revocation. No real database writes or emails.');
}
main().catch(()=>{console.error('Recovery verification failed');process.exitCode=1});
