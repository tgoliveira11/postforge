"use server";

import { IMAGE_POLICY_ERROR } from "@/modules/assets/publication-images";
import { headers } from "next/headers";
import { redirect, forbidden } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdminSession } from "@/modules/admin/authorization";
import { revalidatePublicPaths } from "@/modules/admin/revalidate-public";
import { getPendingArticle, requestArticleReview, reviewArticle } from "@/modules/article-mcp/workflow";
import { adminKeyService, articleMcpEnabled, trustedOrigin } from "./access";

async function reviewInput(form: FormData) {
  const request = await headers();
  if (!articleMcpEnabled() || !trustedOrigin(request.get("origin")) || request.has("authorization")) forbidden();
  const { user } = await requireAdminSession();
  const service = await adminKeyService(user.id);
  if (!service?.isEnabled()) forbidden();
  const id = z.uuid().parse(form.get("id"));
  const version = z.string().min(1).max(256).parse(form.get("version"));
  return { id, version, adminId: user.id };
}

export async function startReview(form: FormData) {
  const { id, version, adminId } = await reviewInput(form);
  try {
    await requestArticleReview(adminId, id, version);
  } catch (error) {
    if (error instanceof Error && error.message === IMAGE_POLICY_ERROR) redirect("/admin/article-mcp?decision=images");
    redirect("/admin/article-mcp?decision=requestFailed");
  }
  revalidatePath("/admin/article-mcp", "layout");
  revalidatePath("/admin/posts", "layout");
  redirect("/admin/article-mcp/" + id);
}

export async function decideArticle(form: FormData) {
  const { id, version, adminId } = await reviewInput(form);
  const decision = z.enum(["approve", "reject"]).parse(form.get("decision"));
  let slug: string;
  try {
    const current = await getPendingArticle(id);
    if (!current || current.version !== version) throw new Error();
    slug = current.post.slug;
    await reviewArticle(adminId, id, version, decision);
  } catch (error) {
    if (error instanceof Error && error.message === IMAGE_POLICY_ERROR) redirect("/admin/article-mcp?decision=images");
    redirect("/admin/article-mcp?decision=conflict");
  }
  revalidatePath("/admin/article-mcp", "layout");
  revalidatePath("/admin/posts", "layout");
  if (decision === "approve") revalidatePublicPaths(slug);
  redirect("/admin/article-mcp");
}
