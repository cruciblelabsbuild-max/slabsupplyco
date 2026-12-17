"use client";
import Link from 'next/link';
import {useSearchParams} from 'next/navigation';
import {ArrowLeft} from 'lucide-react';
import {selectedMembershipPlan} from '../../lib/membership-plan';
export default function MembershipDetailsLink(){
 const params=useSearchParams(),plan=selectedMembershipPlan(params.get('plan'));
 return <Link className="club-back" href={`/membership?plan=${plan}`}><ArrowLeft size={14}/> Membership details</Link>;
}
