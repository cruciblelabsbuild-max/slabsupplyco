import {parseMembershipPlan} from '../../../lib/membership-plan';
import {emailDestination} from "../../../lib/email/links";
import AuthPage from "../../../components/club/AuthPage";
export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in · Slab Supply Co.", robots: { index: false, follow: false } };
export default async function SignInPage({searchParams}:{searchParams:Promise<{next?:string;checkout?:string;card?:string;bag?:string;emailTo?:string;offer?:string;plan?:string}>}) { const {next,checkout,card,bag,emailTo,offer,plan}=await searchParams;return <AuthPage plan={parseMembershipPlan(plan)||undefined} offerCode={offer} emailDestination={emailDestination(emailTo)||undefined} card={bag==="1"?"bag":card} enrollment={checkout==="continue"} next={next==="trades"?"trades":"home"}/>; }
