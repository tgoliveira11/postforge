import { PublicLayout } from "@/components/public/public-layout";
import type { PublicTheme } from "../types";
import { Home } from "./home";
import { Blog } from "./blog";
import { Article } from "./article";
import { Search } from "./search";
import { Categories } from "./categories";
import { Category } from "./category";
import { Tags } from "./tags";
import { Tag } from "./tag";
import { Guide } from "./guide";
import { NotFound } from "./not-found";

export const defaultTheme = {
  Layout: PublicLayout,
  Home,
  Blog,
  Article,
  Search,
  Categories,
  Category,
  Tags,
  Tag,
  Guide,
  NotFound,
} satisfies PublicTheme;
