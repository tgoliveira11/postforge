import { afterEach, expect, it, vi } from "vitest";
import { randomUUID } from "node:crypto";
import { digest, parseSnapshot } from "./catalog";
import { referencedMedia, validMediaIndex } from "./media-index";
import * as store from "./catalog-store";

const { select } = vi.hoisted(() => ({ select:vi.fn() }));
vi.mock("@/db/get-db", () => ({db:{select}}));

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllEnvs(); select.mockReset(); });

it("checks owner, type, canonical URL and exact inline reference before promotion", async () => {
  const namespace = randomUUID();
  const generation = randomUUID();
  const id = randomUUID();
  const date = new Date();
  const card = {
    post:{id,slug:"test",title:"test",excerpt:null,publishedAt:date,updatedAt:date,featured:false,
      pinned:false,categoryId:null,coverAssetId:null,readingTimeMinutes:null},
    tags:[],coverAsset:null,
    category:{id:"cat",slug:"cat",name:"Cat",description:null,createdAt:date,updatedAt:date},
  };
  const payload=JSON.stringify({cards:[card],tags:[],categories:[],media:[],settings:[]});
  const body=JSON.stringify({schema:1,state:"ready",namespace,generation,payload,digest:digest(payload)});
  const snapshot=parseSnapshot(body,namespace)!;
  vi.stubEnv("READER_CATALOG","true");
  vi.stubEnv("READER_INLINE_MEDIA","true");
  vi.stubEnv("READER_CATALOG_STORE","fixture");
  vi.stubEnv("READER_CATALOG_NAMESPACE",namespace);
  vi.stubEnv("DATABASE_URL","postgres://127.0.0.1/reader_catalog_test");
  vi.stubEnv("VERCEL",undefined);
  const read=vi.spyOn(store,"readObject").mockResolvedValue({body,etag:"primary"});
  const save=vi.spyOn(store,"saveCompanion").mockResolvedValue("saved");
  function image(name:string) {
    const storageKey="posts/"+id+"/"+name+".png";
    return {id:randomUUID(),postId:id,storageKey,storageProvider:"local",hash:null,
      publicUrl:"/api/assets/"+storageKey,mimeType:"image/png"};
  }
  const good=image("good");
  const linked=image("linked");
  const og=image("og");
  const candidates=[good,linked,og,{...good,publicUrl:"/other"},{...good,postId:randomUUID()},
    {...good,mimeType:"text/html"},{...good,storageProvider:"public"},{...good,storageKey:"posts/other/test"}];
  const chain={from:()=>chain,innerJoin:()=>chain,where:()=>chain,limit:vi.fn()};
  select.mockReturnValue(chain);
  const owner={id,html:`<img src="${good.publicUrl}"><a href="${linked.publicUrl}">link</a>`,markdown:"",og:og.id};
  chain.limit.mockResolvedValueOnce([owner]).mockResolvedValueOnce(candidates);
  read.mockRejectedValueOnce(Error("first use"));
  expect(await referencedMedia(snapshot,id,good.storageKey)).toMatchObject({id:good.id});
  const saved=save.mock.calls[0][1];
  expect(JSON.parse(saved).entries.map((x:{id:string})=>x.id)).toEqual([good.id,og.id]);
  expect(validMediaIndex(saved,randomUUID(),generation)).toBeUndefined();
  expect(validMediaIndex(saved,namespace,randomUUID())).toBeUndefined();
  expect(validMediaIndex(saved.replace("image/png","image/gif"),namespace,generation)).toBeUndefined();
  const entries = [good, good];
  const duplicate = JSON.stringify({
    entries, namespace, generation, digest: digest(JSON.stringify([namespace,generation,entries])),
  });
  expect(validMediaIndex(duplicate, namespace, generation)).toBeUndefined();
  read.mockResolvedValue({body:saved,etag:"cached"});
  expect(await referencedMedia(snapshot,id,linked.storageKey)).toBeUndefined();
  expect(await referencedMedia(snapshot,id,og.storageKey)).toMatchObject({id:og.id});
  expect(await referencedMedia(snapshot,"other",good.storageKey)).toBeUndefined();
  expect(await referencedMedia(snapshot,"other","posts/other/test")).toBeUndefined();
  expect(select).toHaveBeenCalledTimes(2);
  read.mockRejectedValueOnce(Error("missing")).mockResolvedValueOnce({body:"{}",etag:"pending"});
  chain.limit.mockResolvedValueOnce([{...owner,html:null,markdown:"![ok]("+good.publicUrl+")"}])
    .mockResolvedValueOnce([good]);
  expect(await referencedMedia(snapshot,id,good.storageKey)).toBeUndefined();
  expect(save).toHaveBeenCalledTimes(1);
  vi.stubEnv("READER_INLINE_MEDIA","off");
  expect(await referencedMedia(snapshot,id,good.storageKey)).toBeUndefined();
});
