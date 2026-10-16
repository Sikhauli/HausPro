import {Injectable} from '@nestjs/common';
import {PrismaService} from '../prisma/prisma.service';
import {KIND,COPY} from './activity.map';

const humanize=(a:string)=>a.toLowerCase().split('_').map(w=>w?w[0].toUpperCase()+w.slice(1):w).join(' ');

@Injectable()export class ActivityService{
    constructor(
        private prisma:PrismaService){}
        list(userId:string){
            return this.prisma.activity.findMany(
                {where:{userId},orderBy:{createdAt:'desc'},take:100}
            )
        }
        earnings(userId:string){return this.prisma.escrowTransaction.findMany(
            {where:{proId:userId},orderBy:{createdAt:'desc'},take:100,include:{job:true}}
        )}
        bids(userId:string){return this.prisma.quote.findMany(
            {where:{proId:userId},orderBy:{createdAt:'desc'},take:100,include:{job:true}}
        )}
        async feed(userId:string,limit=100){
            const take=Math.min(Math.max(1,Math.floor(limit)),200);
            const [auditRows, activityRows] = await Promise.all([
                this.prisma.auditEvent.findMany({where:{userId},orderBy:{createdAt:'desc'},take}),
                this.prisma.activity.findMany({where:{userId},orderBy:{createdAt:'desc'},take}),
            ]);
            const auditItems = auditRows.map(e=>{
                const meta=(e.metadata||null) as any;
                const cents=meta?.amountCents;
                const currency=typeof meta?.currency==='string'?meta.currency:'ZAR';
                return {
                    id:`audit:${e.id}`,
                    kind:KIND[e.action]||'default',
                    title:COPY[e.action]||humanize(e.action),
                    description:meta?.reason||meta?.note||meta?.failureReason||meta?.message||null,
                    amount:typeof cents==='number'&&Number.isFinite(cents)?`${currency} ${(cents/100).toFixed(2)}`:null,
                    created_at:e.createdAt.toISOString(),
                    metadata:meta,
                    source:'audit',
                };
            });
            const activityItems = activityRows.map(a=>{
                const meta=(a.metadata||null) as any;
                const cents=meta?.amountCents;
                const currency=typeof meta?.currency==='string'?meta.currency:'ZAR';
                const normalizedType=String(a.type||'').toUpperCase();
                const kind=KIND[normalizedType]||(/PAY|PAYOUT|ESCROW|REFUND/.test(normalizedType)?'payment':/QUOTE|BID/.test(normalizedType)?'quote':/DISPUT/.test(normalizedType)?'dispute':/JOB/.test(normalizedType)?'job':/MESSAGE|CHAT/.test(normalizedType)?'message':'default');
                return {
                    id:`activity:${a.id}`, kind,
                    title:a.message||COPY[normalizedType]||humanize(normalizedType||'EVENT'),
                    description:meta?.reason||meta?.note||null,
                    amount:typeof cents==='number'&&Number.isFinite(cents)?`${currency} ${(cents/100).toFixed(2)}`:null,
                    created_at:a.createdAt.toISOString(), metadata:meta, source:'activity',
                };
            });
            // Keep both event sources visible, but collapse records created for the same event
            // when their resource/action and timestamp are effectively identical.
            const merged=[...auditItems,...activityItems].sort((a,b)=>new Date(b.created_at).getTime()-new Date(a.created_at).getTime());
            const seen=new Set<string>();
            return merged.filter(item=>{
                const meta=item.metadata as any;
                const resource=meta?.jobId||meta?.resourceId||'';
                const signature=`${item.title}|${resource}|${Math.floor(new Date(item.created_at).getTime()/5000)}`;
                if(seen.has(signature))return false;
                seen.add(signature);return true;
            }).slice(0,take);
        }
}
