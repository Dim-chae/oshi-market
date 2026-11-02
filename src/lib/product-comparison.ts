import type {Listing, Seller, ShipMethod} from "./types";

export type ProductOffer = {listing: Listing; seller: Seller};
export type OfferFilter = "all" | "sealed" | "A" | "B" | "C";
export type OfferSort = "price" | "delivered" | "newest";

export function offerShipping(offer: ProductOffer): {method: ShipMethod; fee: number} | undefined {
 const {listing, seller} = offer;
 const free = seller.freeShippingOver !== undefined && listing.price >= seller.freeShippingOver;
 return listing.shipMethods.flatMap(method => {
  if(method === "half" && !seller.storeChains.length)return [];
  const fee = free ? 0 : (listing.shipFees[method] ?? seller.shipFees[method]);
  return Number.isFinite(fee) && fee >= 0 ? [{method,fee}] : [];
 }).sort((a,b)=>a.fee-b.fee || a.method.localeCompare(b.method))[0];
}

export function compareOffers(offers: ProductOffer[], filter: OfferFilter, sort: OfferSort, normalOnly = false): ProductOffer[] {
 return offers.filter(({listing}) => listing.status === "active" && listing.quantity>0 && !listing.isSet)
  .filter(({listing}) => filter === "all" || (filter === "sealed" ? listing.sealed : !listing.sealed && listing.bodyGrade === filter))
  .map(offer=> normalOnly ? {...offer,listing:{...offer.listing,shipMethods:offer.listing.shipMethods.filter(m=>m==="normal")}} : offer)
  .filter(offer=>!normalOnly || offer.listing.shipMethods.length>0)
  .sort((a,b)=>{
   if(sort === "newest")return b.listing.createdAt.localeCompare(a.listing.createdAt) || a.listing.id.localeCompare(b.listing.id);
   const price = (offer: ProductOffer) => sort === "delivered" ? (offerShipping(offer) ? offer.listing.price+offerShipping(offer)!.fee : Infinity) : offer.listing.price;
   return price(a)-price(b) || a.listing.price-b.listing.price || a.listing.id.localeCompare(b.listing.id);
  });
}
