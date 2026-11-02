// Product names and source identifiers checked against the official PUN collection on 2026-11-02.
// These are form presets, not published catalog records or an image license.
export const CATALOG_STARTERS = [
 {code:"4571609339700",character:"치이카와",original:"ちいかわ PUN。マスコット（ちいかわ）"},
 {code:"4571609339731",character:"하치와레",original:"ちいかわ PUN。マスコット（ハチワレ）"},
 {code:"4571609339748",character:"우사기",original:"ちいかわ PUN。マスコット（うさぎ）"},
 {code:"4571609339755",character:"모몽가",original:"ちいかわ PUN。マスコット（モモンガ）"},
 {code:"4571609339762",character:"쿠리만쥬",original:"ちいかわ PUN。マスコット（くりまんじゅう）"},
].map(item=>({...item,name:`PUN. 마스코트 ${item.character}`,series:"PUN。",franchiseId:"chiikawa",type:"mascot" as const,catalogCode:item.code,originalName:item.original,sourceUrl:`https://chiikawamarket.jp/products/${item.code}`}));
