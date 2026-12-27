import { rss, feedResponse } from "@/lib/feed/feed";
import { blogFeed } from "@/lib/feed/site-feeds";

export function GET() {
  return feedResponse(rss(blogFeed("/blog/rss.xml")), "rss");
}

// Lets `output: "export"` write this route as a file.
export function generateStaticParams() {
  return [{}];
}
