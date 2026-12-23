import { load } from "cheerio";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import SignedOutPage from "./page";

it("requires an explicit return to sign-in without presenting autofill fields", () => {
  const $ = load(renderToStaticMarkup(<SignedOutPage />));
  expect($("form,input,meta[http-equiv=refresh]")).toHaveLength(0);
  expect($('a[href="/login"]').text()).toBe("Sign in again");
  expect($('a[href="/"]')).toHaveLength(1);
});
