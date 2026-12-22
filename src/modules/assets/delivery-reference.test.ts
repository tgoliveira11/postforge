import { expect, it, vi } from "vitest";
import { findAssetDeliveryRecord } from "./assets.repository";

const { limit } = vi.hoisted(() => ({limit:vi.fn()}));
vi.mock("@/db/get-db", () => {
  const chain = { select:()=>chain,from:()=>chain,innerJoin:()=>chain,where:()=>chain,limit };
  return { db:chain };
});

const url="/api/assets/posts/abc/image.png";
const row={asset:{publicUrl:url},published:true,referenced:false,legacy:null,inlineHtml:null};

it.each([
  ['<img src="&#47;api/assets/posts/abc/image.png">',null,true],
  ['<img src="'+url+'">',null,true],
  ['<img data-src="'+url+'">',null,false],
  ['<a href="'+url+'">Image</a>',null,false],
  [null,"![photo]("+url+")",true],
  ["   ","![photo]("+url+")",true],
  [null,null,false],
] as const)("checks exact source in %s and %s",async (inline,legacy,referenced)=>{
  limit.mockResolvedValueOnce([{...row,inlineHtml:inline,legacy}]);
  expect(await findAssetDeliveryRecord("posts/abc/image.png","abc")).toEqual({asset:row.asset,published:true,referenced});
});


it("rejects ambiguous storage keys and unpublished inline references",async ()=>{
  limit.mockResolvedValueOnce([]).mockResolvedValueOnce([row,row])
    .mockResolvedValueOnce([{...row,published:false,inlineHtml:'<img src="'+url+'">'}]);
  expect(await findAssetDeliveryRecord("missing")).toBeUndefined();
  expect(await findAssetDeliveryRecord("duplicate")).toBeUndefined();
  expect((await findAssetDeliveryRecord("private"))?.referenced).toBe(false);
});
