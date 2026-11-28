"use client";
import {useEffect,useState} from 'react';
type Preferences={grails:boolean;referrals:boolean;member_deals:boolean};
const choices:[keyof Preferences,string][]=[['grails','Email me upcoming and live grail drops.'],['member_deals','Email me one featured member deal each week.'],['referrals','Email me a monthly referral reminder.']];
export default function EmailPreferences(){
 const [value,setValue]=useState<Preferences|null>(null),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{void fetch('/api/email/preferences',{cache:'no-store'}).then(async r=>{if(!r.ok)throw Error();return r.json() as Promise<Preferences>;}).then(setValue).catch(()=>setMessage('Email preferences could not load.'));},[]);
 async function change(topic:keyof Preferences,enabled:boolean){setBusy(true);setMessage('');try{const response=await fetch('/api/email/preferences',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({[topic]:enabled})});if(!response.ok)throw Error();const data=await response.json() as Preferences;setValue(data);setMessage('Saved.');}catch{setMessage('Could not save. Please try again.');}finally{setBusy(false);}}
 return <div className="profile-email-preferences">{choices.map(([topic,label])=><label key={topic} className="profile-email-choice"><input type="checkbox" checked={value?.[topic]===true} disabled={value===null||busy} onChange={e=>void change(topic,e.target.checked)}/>{label}</label>)}<p>Membership, order and trade updates are always sent when needed.</p>{message&&<p role="status">{message}</p>}</div>;
}
