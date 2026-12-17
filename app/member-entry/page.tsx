import {parseMembershipPlan} from '../../lib/membership-plan';
import {safeCardSlug} from "../../lib/card-intent";
import {emailDestination} from "../../lib/email/links";
import MemberArrival from "../../components/club/MemberArrival";
import {redirect} from "next/navigation";
import {requireMember} from "../../lib/member-session";
import {membershipForUser} from "../../lib/member-subscription";
import {memberArrivalDestination} from "../../lib/member-arrival";
import {pendingActivation} from "../../lib/membership-activation";
export const dynamic="force-dynamic";
export const metadata={title:"Welcome back · Slab Supply Co.",robots:{index:false,follow:false}};
export default async function SignInComplete({searchParams}:{searchParams:Promise<{next?:string;checkout?:string;card?:string;bag?:string;emailTo?:string;offer?:string;plan?:string}>}){
 const member=await requireMember();const {next,checkout,card,bag,emailTo,offer,plan}=await searchParams;
 const enrollment=checkout==="continue";
 const membership=await membershipForUser(member.id);
 const activeMembership=membership.state==="active-test";
 const defaultDestination=memberArrivalDestination({enrollment,activeMembership,next,card:bag==="1"?"bag":card,offerCode:offer,plan:parseMembershipPlan(plan)||undefined});
 const destination=activeMembership?(emailDestination(emailTo)||defaultDestination):defaultDestination;
 if(!activeMembership)redirect(destination);
 const pending=await pendingActivation(member.id);
 if(pending)redirect(pending);
 if(bag==="1"||safeCardSlug(card))redirect(destination);
 return <MemberArrival destination={destination} name={member.name} allowStoredTradeIntent={false} freshNavigation/>;
}
