'use client';
import {useEffect,useState} from 'react';
import {membershipPromotion} from '../lib/membership-plan';
import {membershipOfferBannerText} from '../lib/membership-offer-copy';
export default function MembershipOfferBanner(){
 const [copy,setCopy]=useState(()=>membershipOfferBannerText());
 useEffect(()=>{let timer:ReturnType<typeof setTimeout>;function update(){const current=membershipOfferBannerText();setCopy(current);if(current)timer=setTimeout(update,Math.min(86400000,Math.max(1,membershipPromotion.endsAt-Date.now()+1)));}update();return()=>clearTimeout(timer);},[]);
 return copy?<div className="announcement">{copy}</div>:null;
}
