import {billingConfig} from "../../../lib/billing-config";
import {getMember} from "../../../lib/member-session";
import {membershipForUser} from "../../../lib/member-subscription";
import BagCheckout from "../../../components/club/BagCheckout";
export const dynamic="force-dynamic";
export const metadata={title:"Your bag · Slab Supply Co.",robots:{index:false,follow:false}};
export default async function CheckoutPage({searchParams}:{searchParams:Promise<{continue?:string;canceled?:string;card?:string;identity?:string;offer?:string}>}){
 const member=await getMember();const params=await searchParams;
 const membership=member?await membershipForUser(member.id):null;
 const config=billingConfig();
 return <BagCheckout initialOfferCode={params.offer} signedIn={Boolean(member)} ready={config.ready&&membership?.state!=="unavailable"} mode={config.mode} identity={params.identity==="sign-in"||params.identity==="sign-up"?params.identity:undefined} active={membership?.state==="active-test"} autoContinue={params.continue==="1"} canceled={params.canceled} initialSlug={params.card}/>;
}
