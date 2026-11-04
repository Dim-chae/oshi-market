import {notFound} from "next/navigation";
import {TopBar} from "@/components/TopBar";
import {getListingDetail} from "@/lib/data";
import {listingName} from "@/lib/format";
import {PhotoContributionCompletion} from "./PhotoContributionCompletion";
export default async function Page({searchParams}:{searchParams:Promise<{listing?:string}>}){
 const {listing:id}=await searchParams;
 if(!id||!/^[-a-zA-Z0-9]+$/.test(id)||id.length>64)notFound();
 const detail=await getListingDetail(id);
 if(!detail)notFound();
 return <><TopBar title="판매 등록" backHref={`/listings/${id}`}/><PhotoContributionCompletion listing={detail.listing} title={listingName(detail.listing,detail.product)}/></>;
}
