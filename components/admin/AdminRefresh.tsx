'use client';
import {useRouter} from 'next/navigation';
import {useTransition} from 'react';
export default function AdminRefresh(){const router=useRouter(),[busy,start]=useTransition();return <button type="button" disabled={busy} onClick={()=>{window.dispatchEvent(new Event('ssc-admin-updated'));start(()=>router.refresh());}}>{busy?'Refreshing…':'Refresh'}</button>;}
