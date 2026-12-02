"use client";
import {recordUsage} from "../../lib/usage-client";
import { useAuth } from "@clerk/nextjs";
import { useEffect, useRef } from "react";
// OAuth can activate the browser session while a pre-auth server tree is still
// mounted. Wait for the session token, then request a fresh authenticated tree.
export default function AuthCompletionBridge({ destination }: { destination: string }) {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const started = useRef(false);
  useEffect(() => {
    if (!isLoaded || !isSignedIn || started.current) return;
    started.current = true;
    let canceled=false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    async function finish(attempt = 0) {
      try {
        const token = await getToken({ skipCache: true });
        if (!token) throw new Error("Session is not ready.");
        if(!canceled){await recordUsage("auth_complete",undefined,destination.includes("/join")?"membership":"browse");if(!canceled)window.location.replace(destination);}
      } catch {
        if(canceled)return;
        if (attempt < 2) timer = setTimeout(() => void finish(attempt + 1), 500);
        else started.current = false;
      }
    }
    void finish();
    return () => { canceled=true;started.current=false;if (timer) clearTimeout(timer); };
  }, [isLoaded, isSignedIn, getToken, destination]);
  return null;
}
