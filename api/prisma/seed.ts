import { PrismaClient, Role, VerificationStatus, JobStatus } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
const prisma = new PrismaClient();
async function main() {
  const hash = await bcrypt.hash('Password123!', 12);
  const client = await prisma.user.upsert({
    where:{email:'client@haus.local'}, update:{}, create:{email:'client@haus.local',passwordHash:hash,role:Role.CLIENT,profile:{create:{fullName:'Haus Client',verificationStatus:VerificationStatus.VERIFIED}}}
  });
  const pro = await prisma.user.upsert({
    where:{email:'pro@haus.local'}, update:{}, create:{email:'pro@haus.local',passwordHash:hash,role:Role.PRO,profile:{create:{fullName:'Haus Professional',verificationStatus:VerificationStatus.VERIFIED,skills:['Cleaning','Plumbing']}}}
  });
  await prisma.job.create({data:{clientId:client.id,title:'Demo home service',description:'Seeded job for local integration testing',location:'Johannesburg',amountCents:250000,status:JobStatus.OPEN}});
  console.log({client:client.email,pro:pro.email,password:'Password123!'});
}
main().finally(()=>prisma.$disconnect());
