import { loadEnvFile } from 'node:process';
import { getPrisma } from '../src/db/client';
import { resolveSmtpTransportConfig } from '../src/services/integrations/smtp';
async function main(){
loadEnvFile('.env');
const db=getPrisma();
try {
const user=await db.adminUser.findUnique({where:{email:'services.rvgroup@gmail.com'},select:{status:true}});
const cfg=await resolveSmtpTransportConfig(db);
console.log(JSON.stringify({accountExists:!!user,accountStatus:user?.status??null,transport:cfg.ok?cfg.mode:cfg.code,adminOriginConfigured:!!process.env.ADMIN_URL}));
} finally {await db.$disconnect()}
}
main().catch(()=>{console.error('Recovery inspection failed; no credentials printed.');process.exitCode=1});
