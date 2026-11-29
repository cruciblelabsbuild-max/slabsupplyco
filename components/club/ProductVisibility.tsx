"use client";
import {useEffect,type ReactNode} from 'react';
import {useRouter} from 'next/navigation';
import {useBag} from './BagProvider';
import {productRemovedFromSale} from '../../lib/product-visibility';
export default function ProductVisibility({slug,children}:{slug:string;children:ReactNode}){
 const bag=useBag(),router=useRouter();
 const removed=bag.stockReady&&productRemovedFromSale(slug,bag.selection,bag.stock);
 useEffect(()=>{if(removed)router.replace('/shop');},[removed,router]);
 return removed?null:children;
}
