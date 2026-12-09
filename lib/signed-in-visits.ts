// The account ID must come from verified server auth, never the analytics body.
export const recordSignedInVisitSql=`INSERT INTO ssc_signed_in_visits(session_id,user_id,last_sign_in_at)
VALUES($1::uuid,$2,CASE WHEN $3::boolean THEN now() ELSE NULL END)
ON CONFLICT(session_id,user_id) DO UPDATE SET
last_authenticated_at=now(),
last_sign_in_at=coalesce(excluded.last_sign_in_at,ssc_signed_in_visits.last_sign_in_at)`;

type SignedInVisitWriter={query:(sql:string,params:unknown[])=>PromiseLike<unknown>};

export async function recordSignedInVisit(db:SignedInVisitWriter,sessionId:string,userId:string|null|undefined,event:string):Promise<void>{
 if(!userId)return;
 await db.query(recordSignedInVisitSql,[sessionId,userId,event==='auth_complete']);
}
