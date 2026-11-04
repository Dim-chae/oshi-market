"use client";
import {useCallback, useEffect, useRef, useState} from "react";
import {supabase} from "@/lib/supabase";
import {readPhotoContribution, type PhotoContribution} from "@/lib/photo-contribution";

export function usePhotoContribution(userId: string | undefined) {
  const [state,setState] = useState<{owner:string;value:PhotoContribution|null;error:string}>({owner:"",value:null,error:""});
  const [revision,setRevision] = useState(0);
  const [busy,setBusy] = useState(false);
  const running = useRef(false);
  const owner = useRef<string | undefined>(undefined);
  useEffect(()=>{
    if(!userId)return;
    owner.current=userId;
    let active=true;
    void (async()=>{
      try{
        const {data,error}=await supabase.rpc("my_photo_contribution");
        if(error)throw error;
        const value=readPhotoContribution(data);
        if(active)setState({owner:userId,value,error:""});
      }catch{if(active)setState({owner:userId,value:null,error:"설정 조회 실패"});}
    })();
    return ()=>{active=false;if(owner.current===userId)owner.current=undefined;};
  },[userId,revision]);
  const retry=useCallback(()=>{setState({owner:"",value:null,error:""});setRevision(n=>n+1);},[]);
  async function save(allowed:boolean) {
    if(!userId||state.owner!==userId||!state.value||running.current)return false;
    running.current=true;setBusy(true);
    try{
      const {error}=await supabase.rpc("set_photo_contribution",{p_allowed:allowed,p_expected_user:userId});
      if(error)throw error;
      if(owner.current!==userId)return false;
      setState({owner:userId,value:{...state.value,allowed},error:""});
      return true;
    }catch{if(owner.current===userId)setState(previous=>({...previous,error:"설정 저장 실패 · 다시 시도"}));return false;}
    finally{running.current=false;setBusy(false);}
  }
  const current=state.owner===userId;
  return {value:current?state.value:null,error:current?state.error:"",loading:!current,busy,save,retry};
}
