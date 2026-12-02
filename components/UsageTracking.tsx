"use client";
import {useEffect} from "react";
import {usePathname} from "next/navigation";
import {recordUsage} from "../lib/usage-client";
export default function UsageTracking(){const path=usePathname();useEffect(()=>{void recordUsage("page_view");const heartbeat=setInterval(()=>recordUsage("heartbeat"),30000);return()=>{clearInterval(heartbeat);};},[path]);return null;}
