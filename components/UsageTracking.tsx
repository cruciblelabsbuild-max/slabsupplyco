"use client";
import {useEffect} from "react";
import {usePathname} from "next/navigation";
import {recordUsage} from "../lib/usage-client";
export default function UsageTracking(){const path=usePathname();useEffect(()=>{const timer=setTimeout(()=>recordUsage("page_view"),1000);const heartbeat=setInterval(()=>recordUsage("heartbeat"),30000);return()=>{clearTimeout(timer);clearInterval(heartbeat);};},[path]);return null;}
