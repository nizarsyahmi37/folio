import { atom, feedResponse } from "@/lib/feed/feed";
import { blogFeed } from "@/lib/feed/site-feeds";

export function GET() {
  return feedResponse(atom(blogFeed("/blog/atom.xml")), "atom");
}

// Lets `output: "export"` write this route as a file.
export function generateStaticParams() {
  return [{}];
}
