import type { MetadataRoute } from "next";
import { JOURNAL_RETIRED } from "@/lib/journal-status";
export default function sitemap(): MetadataRoute.Sitemap { return ["", "/about", ...(JOURNAL_RETIRED ? [] : ["/journal"])].map(path=>({url:`https://krasyinspire.com${path}`})); }
